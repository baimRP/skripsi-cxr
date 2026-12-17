"""Pure ONNX Runtime + NumPy/Pillow model inference and Grad-CAM service for 3-class CXR classification.

Designed for serverless CPU deployment (e.g., Vercel Python Functions: <= 2 GB RAM,
<= 500 MB bundle, <= 500 MB /tmp) with strict Sequential Lazy Loading and automatic
streaming download from Hugging Face Hub when local weights are not present.
"""

from __future__ import annotations

import base64
from collections import Counter
from dataclasses import dataclass
import gc
import io
import os
from pathlib import Path
import tempfile
import threading
import time
from typing import Any

import httpx
import numpy as np
import onnxruntime as ort
from PIL import Image

CLASS_NAMES: tuple[str, ...] = ("Normal", "Pneumonia", "Tuberkulosis")

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
INPUT_SIZE = (224, 224)

DEFAULT_HF_MODEL_BASE_URL = "https://huggingface.co/ibrahimrp/cxr-skripsi-onnx/resolve/main"
DOWNLOAD_CHUNK_SIZE = 1024 * 1024  # 1 MB streaming chunks
DOWNLOAD_TIMEOUT_SECONDS = 180.0

MEDICAL_DISCLAIMER = (
    "Sistem ini hanya berfungsi sebagai alat bantu penapisan awal (second opinion) "
    "dan tidak menggantikan diagnosis klinis dokter spesialis radiologi maupun "
    "pemeriksaan medis lanjutan."
)

COLOR_IMAGE_REJECTION_MESSAGE = (
    "Citra yang diunggah terdeteksi sebagai gambar berwarna dan tidak menyerupai "
    "citra rontgen dada (CXR) grayscale. Mohon unggah citra radiografi toraks "
    "frontal yang valid."
)

# Pre-validation thresholds calibrated to tolerate mild film/lightbox tint,
# JPEG compression artifacts, and small clinical corner annotations while
# reliably rejecting ordinary color photographs.
MAX_MEAN_RGB_CHANNEL_DIFF = 15.0
MAX_HIGH_SATURATION_RATIO = 0.08
MIN_RECOMMENDED_DIMENSION_PX = 200


class InvalidCXRImageError(ValueError):
    """Raised when an uploaded image fails CXR grayscale pre-validation."""


def _format_id_decimal(value: float, decimals: int = 2) -> str:
    """Format a floating-point number using Indonesian decimal comma."""
    return f"{value:.{decimals}f}".replace(".", ",")


def _build_jet_colormap_lut() -> np.ndarray:
    """Build an exact 256x3 uint8 RGB JET colormap lookup table using pure NumPy."""
    x = np.linspace(0.0, 1.0, 256, dtype=np.float32)
    r = np.clip(1.5 - np.abs(4.0 * x - 3.0), 0.0, 1.0)
    g = np.clip(1.5 - np.abs(4.0 * x - 2.0), 0.0, 1.0)
    b = np.clip(1.5 - np.abs(4.0 * x - 1.0), 0.0, 1.0)
    lut = np.stack([r, g, b], axis=1)
    return np.clip(np.round(lut * 255.0), 0, 255).astype(np.uint8)


_JET_LUT: np.ndarray = _build_jet_colormap_lut()


def validate_cxr_image(image: Image.Image) -> list[str]:
    """Validate that an uploaded image resembles a grayscale CXR and return warnings.

    Pure Pillow + NumPy implementation (zero OpenCV dependency):
    - Rejects clearly colored (non-grayscale) images by checking mean pairwise RGB
      channel differences and the proportion of visibly chromatic high-saturation
      HSV pixels, while allowing small tolerance for JPEG artifacts or slight tint.
    - Allows low-resolution images (< 200 px on either side) to proceed, returning
      a non-blocking warning so the frontend can inform the user.
    """
    warnings: list[str] = []
    width, height = image.size

    if width < MIN_RECOMMENDED_DIMENSION_PX or height < MIN_RECOMMENDED_DIMENSION_PX:
        warnings.append(
            f"Resolusi citra yang diunggah tergolong rendah ({width} × {height} piksel, "
            f"di bawah {MIN_RECOMMENDED_DIMENSION_PX} piksel). Citra tetap diproses ke "
            "224 × 224 piksel, namun resolusi rendah dapat memengaruhi ketepatan analisis."
        )

    # Native single-channel grayscale modes need no color check.
    if image.mode in {"1", "L", "I", "F", "LA"}:
        return warnings

    rgb_image = image.convert("RGB")
    max_side = max(width, height)
    if max_side > 512:
        scale = 512.0 / max_side
        sample_size = (max(1, int(round(width * scale))), max(1, int(round(height * scale))))
        rgb_sample = rgb_image.resize(sample_size, Image.Resampling.BILINEAR)
    else:
        rgb_sample = rgb_image

    rgb_u8 = np.asarray(rgb_sample, dtype=np.uint8)
    rgb_f32 = rgb_u8.astype(np.float32)

    r = rgb_f32[:, :, 0]
    g = rgb_f32[:, :, 1]
    b = rgb_f32[:, :, 2]

    diff_rg = np.abs(r - g)
    diff_gb = np.abs(g - b)
    diff_rb = np.abs(r - b)
    mean_channel_diff = float((diff_rg.mean() + diff_gb.mean() + diff_rb.mean()) / 3.0)

    # Pure NumPy HSV Value & Saturation (exact equivalent to cv2.COLOR_RGB2HSV 0..255 scale)
    cmax = rgb_u8.max(axis=2)
    cmin = rgb_u8.min(axis=2)
    chroma = cmax - cmin
    value = cmax
    saturation = np.where(
        value > 0,
        np.round((chroma.astype(np.float32) * 255.0) / np.maximum(value.astype(np.float32), 1.0)),
        0.0,
    )
    high_sat_ratio = float(np.mean((saturation >= 50.0) & (value >= 25) & (chroma >= 20)))

    if (
        mean_channel_diff > MAX_MEAN_RGB_CHANNEL_DIFF
        or high_sat_ratio > MAX_HIGH_SATURATION_RATIO
    ):
        raise InvalidCXRImageError(COLOR_IMAGE_REJECTION_MESSAGE)

    return warnings


LAYMAN_INTERPRETATIONS: dict[str, dict[str, str]] = {
    "Normal": {
        "title": "Pola Citra Paru Tampak Normal",
        "explanation": (
            "Model AI tidak mendeteksi pola kelainan visual yang menonjol seperti "
            "tanda infeksi paru (pneumonia) atau gambaran khas tuberkulosis pada "
            "citra rontgen dada ini."
        ),
        "next_step": (
            "Meski hasil skrining awal menunjukkan pola normal, tetap konsultasikan "
            "dengan dokter apabila Anda merasakan keluhan pernapasan seperti batuk "
            "berkepanjangan, demam, atau sesak napas."
        ),
    },
    "Pneumonia": {
        "title": "Terdeteksi Pola yang Mengarah ke Pneumonia",
        "explanation": (
            "Model AI menemukan area bayangan atau konsolidasi pada jaringan paru "
            "yang secara visual sering berkaitan dengan peradangan paru (pneumonia). "
            "Area berwarna merah hingga kuning pada peta Grad-CAM menunjukkan bagian "
            "citra yang paling memengaruhi penilaian sistem."
        ),
        "next_step": (
            "Disarankan untuk segera berkonsultasi dengan dokter atau fasilitas "
            "kesehatan agar hasil rontgen ini dapat dievaluasi secara menyeluruh "
            "bersama gejala klinis dan pemeriksaan penunjang lainnya."
        ),
    },
    "Tuberkulosis": {
        "title": "Terdeteksi Pola yang Mengarah ke Tuberkulosis (TB)",
        "explanation": (
            "Model AI mengenali pola visual pada area paru yang sering ditemukan "
            "pada kasus tuberkulosis paru. Peta warna Grad-CAM menandai area paru "
            "yang menjadi fokus utama model saat membuat prediksi ini."
        ),
        "next_step": (
            "Mohon tidak panik—hasil ini bukan diagnosis pasti. Segera periksakan "
            "diri ke dokter atau puskesmas/rumah sakit untuk konfirmasi melalui "
            "evaluasi dokter dan pemeriksaan lanjutan (seperti tes dahak/TCM)."
        ),
    },
}

MODEL_ALIASES: dict[str, str] = {
    "vgg16": "vgg16",
    "vgg-16": "vgg16",
    "vgg_16": "vgg16",
    "resnet50": "resnet50",
    "resnet-50": "resnet50",
    "resnet_50": "resnet50",
    "mobilenetv2": "mobilenetv2",
    "mobilenet-v2": "mobilenetv2",
    "mobilenet_v2": "mobilenetv2",
}

COMPARE_ORDER: tuple[str, ...] = ("vgg16", "resnet50", "mobilenetv2")


@dataclass(frozen=True)
class ModelSpec:
    key: str
    display_name: str
    paradigm: str
    onnx_filename: str
    gradcam_npz_filename: str | None
    target_layer_desc: str
    num_parameters: int
    default_size_mb: float


MODEL_SPECS: dict[str, ModelSpec] = {
    "vgg16": ModelSpec(
        key="vgg16",
        display_name="VGG-16",
        paradigm="Plain Deep Network",
        onnx_filename="best_vgg16.onnx",
        gradcam_npz_filename=None,
        target_layer_desc="model.features[-3]",
        num_parameters=134_272_835,
        default_size_mb=256.13,
    ),
    "resnet50": ModelSpec(
        key="resnet50",
        display_name="ResNet-50",
        paradigm="Deep Residual Learning",
        onnx_filename="best_resnet50.onnx",
        gradcam_npz_filename="best_resnet50_gradcam.npz",
        target_layer_desc="model.layer4[-1]",
        num_parameters=23_514_179,
        default_size_mb=89.62,
    ),
    "mobilenetv2": ModelSpec(
        key="mobilenetv2",
        display_name="MobileNetV2",
        paradigm="Inverted Residual Lightweight",
        onnx_filename="best_mobilenetv2.onnx",
        gradcam_npz_filename="best_mobilenetv2_gradcam.npz",
        target_layer_desc="model.features[-1]",
        num_parameters=2_227_715,
        default_size_mb=8.47,
    ),
}


def _rgb_array_to_base64_png(rgb_array: np.ndarray) -> str:
    """Encode an HxWx3 uint8 RGB numpy array to a PNG base64 data URL."""
    img = Image.fromarray(rgb_array.astype(np.uint8), mode="RGB")
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    b64 = base64.b64encode(buffer.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def _softmax_np(logits_1d: np.ndarray) -> np.ndarray:
    shifted = logits_1d.astype(np.float32) - float(np.max(logits_1d))
    exps = np.exp(shifted)
    return exps / float(np.sum(exps))


def _normalize_cam(cam: np.ndarray) -> np.ndarray:
    cam_pos = np.maximum(cam.astype(np.float32), 0.0)
    cmin = float(cam_pos.min())
    cmax = float(cam_pos.max())
    if cmax > cmin:
        return (cam_pos - cmin) / (cmax - cmin)
    return np.zeros_like(cam_pos, dtype=np.float32)


def _compute_gradcam_gap(
    feature_map: np.ndarray, fc_weight: np.ndarray, pred_idx: int
) -> np.ndarray:
    """Exact Grad-CAM for Global Average Pooling + Linear heads (MobileNetV2, ResNet-50)."""
    fmap = feature_map[0].astype(np.float32)  # [C, H, W]
    h, w = fmap.shape[1], fmap.shape[2]
    weights = fc_weight[pred_idx].astype(np.float32) / float(h * w)  # [C]
    cam = np.tensordot(weights, fmap, axes=(0, 0))  # [H, W]
    return _normalize_cam(cam)


def _compute_gradcam_vgg16(feature_map: np.ndarray, d_pooled: np.ndarray) -> np.ndarray:
    """Exact VGG-16 Grad-CAM finishing backward pass through MaxPool2d(2,2) and ReLU."""
    d_pool = d_pooled[0].astype(np.float32)  # [512, 7, 7]
    a_conv = feature_map[0].astype(np.float32)  # [512, 14, 14]
    a_relu = np.maximum(a_conv, 0.0)

    patches = a_relu.reshape(512, 7, 2, 7, 2).transpose(0, 1, 3, 2, 4).reshape(512, 7, 7, 4)
    argmax_idx = np.argmax(patches, axis=-1)  # [512, 7, 7]

    d_patches = np.zeros_like(patches, dtype=np.float32)
    c_idx, h_idx, w_idx = np.indices((512, 7, 7))
    d_patches[c_idx, h_idx, w_idx, argmax_idx] = d_pool
    d_relu = d_patches.reshape(512, 7, 7, 2, 2).transpose(0, 1, 3, 2, 4).reshape(512, 14, 14)

    d_conv = d_relu * (a_conv > 0.0)
    weights = d_conv.mean(axis=(1, 2))  # [512]
    cam = np.tensordot(weights, a_conv, axes=(0, 0))  # [14, 14]
    return _normalize_cam(cam)


def _render_gradcam_images(
    cam_norm: np.ndarray, resized_rgb: np.ndarray
) -> tuple[str, str]:
    """Resize normalized CAM to 224x224, apply JET colormap LUT, and blend overlay using Pillow+NumPy."""
    cam_pil = Image.fromarray(cam_norm.astype(np.float32), mode="F").resize(
        INPUT_SIZE, Image.Resampling.BILINEAR
    )
    cam_resized = np.asarray(cam_pil, dtype=np.float32)
    cam_uint8 = np.clip(np.round(cam_resized * 255.0), 0, 255).astype(np.uint8)

    heatmap_rgb = _JET_LUT[cam_uint8]  # [224, 224, 3] uint8 RGB
    overlay_rgb = np.clip(
        np.round(resized_rgb.astype(np.float32) * 0.55 + heatmap_rgb.astype(np.float32) * 0.45),
        0,
        255,
    ).astype(np.uint8)

    return _rgb_array_to_base64_png(heatmap_rgb), _rgb_array_to_base64_png(overlay_rgb)


def _build_layman_summary(predicted_class: str, confidence_pct: float) -> dict[str, str]:
    """Build an easy-to-understand Indonesian explanation for non-medical users."""
    template = LAYMAN_INTERPRETATIONS[predicted_class]
    formatted_conf = f"{_format_id_decimal(confidence_pct, 2)}%"
    if confidence_pct >= 85.0:
        confidence_note = (
            f"Tingkat keyakinan model tergolong tinggi ({formatted_conf})."
        )
    elif confidence_pct >= 65.0:
        confidence_note = (
            f"Tingkat keyakinan model berada pada level sedang ({formatted_conf}), "
            "sehingga verifikasi dokter sangat dianjurkan."
        )
    else:
        confidence_note = (
            f"Tingkat keyakinan model relatif rendah ({formatted_conf}), "
            "menunjukkan pola citra memiliki kemiripan antar-kelas dan perlu penilaian langsung dokter."
        )

    full_text = (
        f"{template['title']}. {template['explanation']} "
        f"{confidence_note} {template['next_step']}"
    )
    return {
        "title": template["title"],
        "explanation": template["explanation"],
        "confidence_note": confidence_note,
        "next_step": template["next_step"],
        "text": full_text,
    }


def normalize_model_name(name: str) -> str:
    """Normalize user-provided model name to canonical key."""
    key = MODEL_ALIASES.get(name.strip().lower())
    if key is None:
        valid = ", ".join(COMPARE_ORDER)
        raise ValueError(f"Model '{name}' tidak dikenali. Pilihan yang tersedia: {valid}")
    return key


def _resolve_default_cache_dir() -> Path:
    """Use /tmp/cxr_onnx_models on Linux/Vercel, or OS tempdir fallback on Windows."""
    env_dir = os.getenv("ONNX_CACHE_DIR", "").strip()
    if env_dir:
        return Path(env_dir)
    if os.name == "posix":
        return Path("/tmp/cxr_onnx_models")
    return Path(tempfile.gettempdir()) / "cxr_onnx_models"


class CXRModelService:
    """Manages ONNX Runtime CXR inference & NumPy Grad-CAM with Sequential Lazy Loading."""

    def __init__(
        self,
        weights_dir: Path | str | None = None,
        cache_dir: Path | str | None = None,
    ) -> None:
        self.local_weights_dir = (
            Path(weights_dir)
            if weights_dir is not None
            else Path(__file__).resolve().parent / "weights_onnx"
        )
        self.cache_dir = (
            Path(cache_dir) if cache_dir is not None else _resolve_default_cache_dir()
        )
        self.device = "cpu"
        self.load_errors: dict[str, str] = {}

        # Single global inference lock guarantees at most 1 ONNX session is ever in RAM
        # at a time, keeping peak memory well under Vercel's 2 GB ceiling.
        self._inference_lock = threading.Lock()
        self._download_locks_guard = threading.Lock()
        self._download_locks: dict[str, threading.Lock] = {}

    def _get_hf_base_url(self) -> str:
        return os.getenv("HF_MODEL_BASE_URL", DEFAULT_HF_MODEL_BASE_URL).strip().rstrip("/")

    def _get_download_lock(self, filename: str) -> threading.Lock:
        with self._download_locks_guard:
            lock = self._download_locks.get(filename)
            if lock is None:
                lock = threading.Lock()
                self._download_locks[filename] = lock
            return lock

    def _find_existing_artifact(self, filename: str) -> Path | None:
        """Check local backend/weights_onnx first, then /tmp cache (no network)."""
        local_path = self.local_weights_dir / filename
        if local_path.is_file() and local_path.stat().st_size > 0:
            return local_path
        cached_path = self.cache_dir / filename
        if cached_path.is_file() and cached_path.stat().st_size > 0:
            return cached_path
        return None

    def _ensure_artifact(self, filename: str) -> Path:
        """Resolve artifact locally or stream-download atomically from HF Hub into /tmp cache."""
        existing = self._find_existing_artifact(filename)
        if existing is not None:
            return existing

        lock = self._get_download_lock(filename)
        with lock:
            # Double-check after acquiring per-file lock
            existing = self._find_existing_artifact(filename)
            if existing is not None:
                return existing

            self.cache_dir.mkdir(parents=True, exist_ok=True)
            target_path = self.cache_dir / filename
            part_path = self.cache_dir / f"{filename}.part"
            url = f"{self._get_hf_base_url()}/{filename}"

            headers = {"User-Agent": "cxr-skripsi-onnx-runtime/1.0"}
            hf_token = os.getenv("HF_TOKEN", "").strip()
            if hf_token:
                headers["Authorization"] = f"Bearer {hf_token}"

            try:
                with httpx.Client(
                    follow_redirects=True,
                    timeout=httpx.Timeout(
                        connect=20.0,
                        read=DOWNLOAD_TIMEOUT_SECONDS,
                        write=30.0,
                        pool=20.0,
                    ),
                    headers=headers,
                ) as client:
                    with client.stream("GET", url) as resp:
                        if resp.status_code != 200:
                            raise RuntimeError(
                                f"Gagal mengunduh model '{filename}' dari {url} (HTTP {resp.status_code})."
                            )
                        bytes_written = 0
                        with part_path.open("wb") as fh:
                            for chunk in resp.iter_bytes(chunk_size=DOWNLOAD_CHUNK_SIZE):
                                if chunk:
                                    fh.write(chunk)
                                    bytes_written += len(chunk)
                            fh.flush()

                if bytes_written <= 0:
                    raise RuntimeError(f"Berkas unduhan '{filename}' kosong (0 byte).")

                os.replace(part_path, target_path)
                return target_path
            except Exception as exc:
                if part_path.exists():
                    try:
                        part_path.unlink()
                    except OSError:
                        pass
                if isinstance(exc, RuntimeError):
                    raise
                raise RuntimeError(
                    f"Gagal mengunduh artefak model '{filename}' dari Hugging Face: {exc}"
                ) from exc

    def _create_session_options(self) -> ort.SessionOptions:
        """Low-RAM, deterministic single-thread ONNX Runtime CPU session options."""
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 1
        opts.inter_op_num_threads = 1
        opts.enable_mem_pattern = True
        # Disable CPU arena retention so deleting a session immediately releases RAM back to OS
        opts.enable_cpu_mem_arena = False
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
        return opts

    def load_all_models(self) -> None:
        """No-op under Sequential Lazy Loading (keeps startup & health checks instant)."""
        self.load_errors.clear()

    def get_health_info(self) -> dict[str, Any]:
        """Fast health status without loading any ONNX session or triggering network downloads."""
        models_status: dict[str, Any] = {}
        for model_key in COMPARE_ORDER:
            spec = MODEL_SPECS[model_key]
            existing_onnx = self._find_existing_artifact(spec.onnx_filename)
            size_mb = (
                round(existing_onnx.stat().st_size / (1024 * 1024), 2)
                if existing_onnx is not None
                else spec.default_size_mb
            )

            models_status[model_key] = {
                "loaded": True,
                "ready": True,
                "cached_locally": existing_onnx is not None,
                "display_name": spec.display_name,
                "paradigm": spec.paradigm,
                "weight_file": spec.onnx_filename,
                "target_layer": spec.target_layer_desc,
                "size_mb": size_mb,
                "num_parameters": spec.num_parameters,
                "num_parameters_millions": round(spec.num_parameters / 1e6, 2),
            }

        return {
            "status": "ok",
            "device": self.device,
            "runtime": "onnxruntime",
            "onnxruntime_version": ort.__version__,
            "execution_provider": "CPUExecutionProvider",
            "lazy_loading": True,
            "cuda_available": False,
            "classes": list(CLASS_NAMES),
            "loaded_models_count": len(COMPARE_ORDER),
            "total_models_count": len(COMPARE_ORDER),
            "models": models_status,
        }

    def preprocess_image(
        self, image: Image.Image
    ) -> tuple[np.ndarray, np.ndarray, str]:
        """Apply exact SPEC_SKRIPSI.md preprocessing using Pillow + NumPy (no torchvision).

        Pipeline: RGB -> Resize((224, 224), BILINEAR) -> float32/255 -> ImageNet Normalize -> NCHW.
        """
        rgb_image = image.convert("RGB")
        resized_image = rgb_image.resize(INPUT_SIZE, Image.Resampling.BILINEAR)
        resized_np = np.asarray(resized_image, dtype=np.uint8)

        arr = resized_np.astype(np.float32) / 255.0
        arr = (arr - IMAGENET_MEAN) / IMAGENET_STD
        nchw = np.ascontiguousarray(arr.transpose(2, 0, 1)[np.newaxis, ...], dtype=np.float32)

        original_b64 = _rgb_array_to_base64_png(resized_np)
        return nchw, resized_np, original_b64

    def predict_single(
        self,
        model_key: str,
        input_tensor: np.ndarray,
        resized_rgb: np.ndarray,
        original_b64: str,
    ) -> dict[str, Any]:
        """Run strict Sequential Lazy ONNX inference + pure NumPy Grad-CAM for a single model."""
        canonical_key = normalize_model_name(model_key)
        spec = MODEL_SPECS[canonical_key]

        onnx_path = self._ensure_artifact(spec.onnx_filename)
        npz_path = (
            self._ensure_artifact(spec.gradcam_npz_filename)
            if spec.gradcam_npz_filename is not None
            else None
        )
        size_mb = round(onnx_path.stat().st_size / (1024 * 1024), 2)

        input_array = np.ascontiguousarray(input_tensor, dtype=np.float32)

        with self._inference_lock:
            session: ort.InferenceSession | None = None
            try:
                sess_opts = self._create_session_options()
                session = ort.InferenceSession(
                    str(onnx_path),
                    sess_options=sess_opts,
                    providers=["CPUExecutionProvider"],
                )
                input_name = session.get_inputs()[0].name

                start_time = time.perf_counter()
                ort_outputs = session.run(None, {input_name: input_array})
                latency_ms = (time.perf_counter() - start_time) * 1000.0
            except Exception as exc:
                self.load_errors[canonical_key] = f"{type(exc).__name__}: {exc}"
                raise RuntimeError(
                    f"Gagal menjalankan inferensi ONNX pada model '{spec.display_name}': {exc}"
                ) from exc
            finally:
                if session is not None:
                    del session
                gc.collect()

        # Post-processing & exact NumPy Grad-CAM (outside ORT session memory footprint)
        logits_1d = ort_outputs[0][0]
        probs = _softmax_np(logits_1d)
        pred_idx = int(np.argmax(probs))
        pred_class = CLASS_NAMES[pred_idx]
        confidence_pct = round(float(probs[pred_idx]) * 100.0, 2)

        if canonical_key in ("mobilenetv2", "resnet50"):
            assert npz_path is not None
            with np.load(npz_path) as npz_data:
                fc_weight = npz_data["fc_weight"]
            cam_norm = _compute_gradcam_gap(ort_outputs[1], fc_weight, pred_idx)
        else:
            # VGG-16 ONNX outputs: (logits, feature_map, d_pooled) — zero .npz needed
            cam_norm = _compute_gradcam_vgg16(ort_outputs[1], ort_outputs[2])

        heatmap_b64, overlay_b64 = _render_gradcam_images(cam_norm, resized_rgb)

        probabilities = {
            class_name: round(float(probs[idx]) * 100.0, 2)
            for idx, class_name in enumerate(CLASS_NAMES)
        }
        layman = _build_layman_summary(pred_class, confidence_pct)

        return {
            "model_key": spec.key,
            "model_name": spec.display_name,
            "paradigm": spec.paradigm,
            "target_layer": spec.target_layer_desc,
            "predicted_class": pred_class,
            "predicted_index": pred_idx,
            "confidence": confidence_pct,
            "probabilities": probabilities,
            "latency_ms": round(latency_ms, 2),
            "model_size_mb": size_mb,
            "num_parameters": spec.num_parameters,
            "num_parameters_millions": round(spec.num_parameters / 1e6, 2),
            "original_image_base64": original_b64,
            "gradcam_overlay_base64": overlay_b64,
            "gradcam_heatmap_base64": heatmap_b64,
            "layman_summary": layman,
        }

    def predict_compare(
        self,
        input_tensor: np.ndarray,
        resized_rgb: np.ndarray,
        original_b64: str,
    ) -> tuple[list[dict[str, Any]], dict[str, Any]]:
        """Run all 3 models sequentially (lazy load -> infer -> free RAM) and compute consensus."""
        results = [
            self.predict_single(model_key, input_tensor, resized_rgb, original_b64)
            for model_key in COMPARE_ORDER
        ]

        vote_counts = Counter(r["predicted_class"] for r in results)
        top_class, top_count = vote_counts.most_common(1)[0]
        total_models = len(results)
        is_unanimous = top_count == total_models

        fastest = min(results, key=lambda r: r["latency_ms"])
        highest_conf = max(results, key=lambda r: r["confidence"])

        if is_unanimous:
            status = "unanimous"
            summary_text = (
                f"Konsensus Penuh ({top_count}/{total_models} model): Seluruh arsitektur "
                f"sepakat memprediksi kelas {top_class}."
            )
            consensus_layman = _build_layman_summary(
                top_class,
                round(
                    sum(r["confidence"] for r in results) / total_models,
                    2,
                ),
            )
        elif top_count >= 2:
            status = "majority"
            dissenting = [r for r in results if r["predicted_class"] != top_class]
            dissent_desc = ", ".join(
                f"{r['model_name']} ({r['predicted_class']})" for r in dissenting
            )
            summary_text = (
                f"Konsensus Mayoritas ({top_count}/{total_models} model): Mayoritas "
                f"memprediksi {top_class}, namun berbeda dengan {dissent_desc}. "
                "Disarankan audit visual Grad-CAM dan evaluasi dokter."
            )
            majority_confs = [
                r["confidence"] for r in results if r["predicted_class"] == top_class
            ]
            consensus_layman = _build_layman_summary(
                top_class,
                round(sum(majority_confs) / len(majority_confs), 2),
            )
        else:
            status = "divergent"
            summary_text = (
                "Tidak Ada Konsensus (3 model memprediksi kelas berbeda). "
                "Citra memiliki pola ambigu dan memerlukan pemeriksaan langsung dokter radiologi."
            )
            consensus_layman = {
                "title": "Ketiga Model Memberikan Prediksi Berbeda",
                "explanation": (
                    "Ketiga arsitektur AI tidak mencapai kesepakatan atas pola citra rontgen "
                    "dada ini. Perbedaan tersebut biasanya menandakan fitur visual paru yang "
                    "samar atau tumpang tindih antar kondisi."
                ),
                "confidence_note": (
                    "Keyakinan tertinggi sementara berasal dari "
                    f"{highest_conf['model_name']} ({highest_conf['predicted_class']} "
                    f"{_format_id_decimal(highest_conf['confidence'], 2)}%)."
                ),
                "next_step": (
                    "Mohon konsultasikan langsung citra rontgen ini kepada dokter atau "
                    "spesialis radiologi untuk penilaian klinis yang akurat."
                ),
                "text": (
                    "Ketiga model AI memberikan hasil yang berbeda sehingga tidak tercapai "
                    "konsensus. Disarankan segera melakukan evaluasi langsung dengan dokter "
                    "spesialis radiologi."
                ),
            }

        consensus = {
            "status": status,
            "is_unanimous": is_unanimous,
            "agreed_class": top_class if top_count >= 2 else None,
            "agreement_count": top_count,
            "total_models": total_models,
            "votes": dict(vote_counts),
            "summary": summary_text,
            "fastest_model": {
                "model_key": fastest["model_key"],
                "model_name": fastest["model_name"],
                "latency_ms": fastest["latency_ms"],
            },
            "highest_confidence_model": {
                "model_key": highest_conf["model_key"],
                "model_name": highest_conf["model_name"],
                "predicted_class": highest_conf["predicted_class"],
                "confidence": highest_conf["confidence"],
            },
            "layman_summary": consensus_layman,
        }

        return results, consensus
