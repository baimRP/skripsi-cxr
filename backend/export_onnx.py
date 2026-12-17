"""Export PyTorch CXR models (.pth) to ONNX (.onnx) + NumPy Grad-CAM weights (.npz).

Usage:
    # Ensure ONNX tools are installed in backend venv first:
    #   pip install onnx onnxruntime onnxconverter-common
    python export_onnx.py

Exports to `backend/weights_onnx/`:
  - best_mobilenetv2.onnx (FP32: outputs `logits`, `feature_map`) + best_mobilenetv2_gradcam.npz
  - best_resnet50.onnx    (FP32: outputs `logits`, `feature_map`) + best_resnet50_gradcam.npz
  - best_vgg16.onnx       (Weight-only FP16 with shared Cast->FP32 for CPU EP, ~256 MB < 270 MB:
                           outputs `logits`, `feature_map`, `d_pooled` — no VGG-16 .npz needed!)
"""

from __future__ import annotations

import inspect
import io
import json
from pathlib import Path
import sys
from typing import Any

import numpy as np
from PIL import Image
import torch
import torch.nn as nn
import torch.nn.functional as F

try:
    import onnx
    from onnx import TensorProto, helper, numpy_helper
    import onnxruntime as ort
except ImportError as exc:
    print(
        "ERROR: Paket ONNX belum terpasang di environment ini.\n"
        "Jalankan perintah berikut di venv backend:\n"
        "    pip install onnx onnxruntime onnxconverter-common\n"
        f"Detail: {exc}",
        file=sys.stderr,
    )
    sys.exit(1)

try:
    import onnxconverter_common  # noqa: F401
    HAS_ONNXCONVERTER = True
except ImportError:
    HAS_ONNXCONVERTER = False

from model_service import (  # noqa: E402
    CLASS_NAMES,
    CXRModelService,
    INPUT_SIZE,
    MODEL_SPECS,
    _build_architecture,
    _extract_state_dict,
)

BACKEND_DIR = Path(__file__).resolve().parent
WEIGHTS_DIR = BACKEND_DIR / "weights"
ONNX_DIR = BACKEND_DIR / "weights_onnx"
MANIFEST_PATH = BACKEND_DIR / "data" / "kaggle_test_manifest.json"
DRIVE_CACHE_DIR = BACKEND_DIR / "data" / "drive_cache"
OPSET_VERSION = 17


# ---------------------------------------------------------------------------
# Multi-output wrapper modules matching exact architectures in model_service.py
# ---------------------------------------------------------------------------

class MobileNetV2ExportWrapper(nn.Module):
    """Returns (logits, feature_map) where feature_map == model.features[-1] output."""

    def __init__(self, model: nn.Module) -> None:
        super().__init__()
        self.model = model

    def forward(self, x: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        feature_map = self.model.features(x)  # [N, 1280, 7, 7]
        pooled = F.adaptive_avg_pool2d(feature_map, (1, 1)).flatten(1)
        logits = self.model.classifier(pooled)  # [N, 3]
        return logits, feature_map


class ResNet50ExportWrapper(nn.Module):
    """Returns (logits, feature_map) where feature_map == model.layer4[-1] output."""

    def __init__(self, model: nn.Module) -> None:
        super().__init__()
        self.model = model

    def forward(self, x: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        x = self.model.conv1(x)
        x = self.model.bn1(x)
        x = self.model.relu(x)
        x = self.model.maxpool(x)

        x = self.model.layer1(x)
        x = self.model.layer2(x)
        x = self.model.layer3(x)
        feature_map = self.model.layer4(x)  # [N, 2048, 7, 7]

        pooled = self.model.avgpool(feature_map).flatten(1)
        logits = self.model.fc(pooled)  # [N, 3]
        return logits, feature_map


class VGG16ExportWrapper(nn.Module):
    """Returns (logits, feature_map, d_pooled) with analytical classifier backward in-graph.

    Target layer in SPEC_SKRIPSI.md / model_service.py is `model.features[-3]`
    (features[28]: Conv2d(512, 512, 3x3, pad=1)), followed by:
      features[-2] (ReLU) -> features[-1] (MaxPool2d(2,2)) -> avgpool -> flatten
      -> classifier[0] (Linear 25088->4096) -> classifier[1] (ReLU) -> [Dropout]
      -> classifier[3] (Linear 4096->4096)  -> classifier[4] (ReLU) -> [Dropout]
      -> classifier[6] (Linear 4096->3)

    Reuses `fc6.weight`, `fc3.weight`, and `fc0.weight` directly (untransposed!) for the
    analytical backward `fc6 -> ReLU -> fc3 -> ReLU -> fc0`, so ONNX shares each weight
    initializer & single FP16->FP32 Cast node across forward and backward with zero duplication.
    """

    def __init__(self, model: nn.Module) -> None:
        super().__init__()
        self.features_until_target = nn.Sequential(*list(model.features.children())[:-2])
        self.features_after_target = nn.Sequential(*list(model.features.children())[-2:])
        self.avgpool = model.avgpool
        self.fc0 = model.classifier[0]
        self.relu0 = model.classifier[1]
        self.fc3 = model.classifier[3]
        self.relu3 = model.classifier[4]
        self.fc6 = model.classifier[6]
        self.num_classes = len(CLASS_NAMES)

    def forward(
        self, x: torch.Tensor
    ) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        # Forward pass
        feature_map = self.features_until_target(x)  # [N, 512, 14, 14]
        h = self.features_after_target(feature_map)  # [N, 512, 7, 7]
        h = self.avgpool(h)
        flat = torch.flatten(h, 1)  # [N, 25088]

        fc1_out = self.relu0(self.fc0(flat))  # [N, 4096]
        fc2_out = self.relu3(self.fc3(fc1_out))  # [N, 4096]
        logits = self.fc6(fc2_out)  # [N, 3]

        # Analytical backward pass through classifier (reusing fc6/fc3/fc0 weights directly)
        pred_idx = torch.argmax(logits, dim=1)  # [N]
        one_hot = F.one_hot(pred_idx, num_classes=self.num_classes).to(logits.dtype)  # [N, 3]

        d_fc2 = torch.matmul(one_hot, self.fc6.weight)  # [N, 4096]
        d_z2 = d_fc2 * (fc2_out > 0).to(logits.dtype)
        d_fc1 = torch.matmul(d_z2, self.fc3.weight)  # [N, 4096]
        d_z1 = d_fc1 * (fc1_out > 0).to(logits.dtype)
        d_flat = torch.matmul(d_z1, self.fc0.weight)  # [N, 25088]
        d_pooled = d_flat.reshape(-1, 512, 7, 7)  # [N, 512, 7, 7]

        return logits, feature_map, d_pooled


# ---------------------------------------------------------------------------
# Weight-only FP16 compression (CPU Execution Provider safe)
# ---------------------------------------------------------------------------

def compress_weights_to_fp16_cpu_safe(
    model_proto: onnx.ModelProto,
    min_numel: int = 1024,
) -> tuple[onnx.ModelProto, int]:
    """Convert large FP32 initializers to FP16 and insert Cast(FP16->FP32) nodes.

    Keeps all operator computations (Conv, Gemm, ReLU, Pool) and model I/O in FP32
    so ONNX Runtime CPUExecutionProvider executes with zero errors and minimal drift,
    while shrinking VGG-16 weights from ~512 MB down to ~256 MB.
    """
    graph = model_proto.graph
    fp16_limit = float(np.finfo(np.float16).max)
    converted_names: dict[str, str] = {}
    new_initializers: list[onnx.TensorProto] = []
    cast_nodes: list[onnx.NodeProto] = []

    for init in graph.initializer:
        if init.data_type == TensorProto.FLOAT:
            arr = numpy_helper.to_array(init)
            if arr.size >= min_numel:
                clipped = np.clip(arr, -fp16_limit, fp16_limit).astype(np.float16)
                fp16_name = f"{init.name}__fp16"
                fp16_tensor = numpy_helper.from_array(clipped, name=fp16_name)
                new_initializers.append(fp16_tensor)

                cast_out_name = f"{init.name}__fp32"
                cast_node = helper.make_node(
                    "Cast",
                    inputs=[fp16_name],
                    outputs=[cast_out_name],
                    name=f"Cast_{init.name}_to_fp32",
                    to=TensorProto.FLOAT,
                )
                cast_nodes.append(cast_node)
                converted_names[init.name] = cast_out_name
                continue
        new_initializers.append(init)

    # Rewire every consumer node input to use the FP32 Cast output
    for node in graph.node:
        for idx, inp in enumerate(node.input):
            if inp in converted_names:
                node.input[idx] = converted_names[inp]

    # Replace initializers & prepend Cast nodes before existing compute nodes
    del graph.initializer[:]
    graph.initializer.extend(new_initializers)

    existing_nodes = list(graph.node)
    del graph.node[:]
    graph.node.extend(cast_nodes)
    graph.node.extend(existing_nodes)

    return model_proto, len(converted_names)


# ---------------------------------------------------------------------------
# PyTorch loading & ONNX export helpers
# ---------------------------------------------------------------------------

def load_pytorch_model(model_key: str) -> tuple[nn.Module, nn.Module]:
    spec = MODEL_SPECS[model_key]
    weight_path = WEIGHTS_DIR / spec.weight_filename
    if not weight_path.is_file():
        raise FileNotFoundError(f"Weight file not found: {weight_path}")

    model, target_layer = _build_architecture(model_key)
    try:
        checkpoint = torch.load(weight_path, map_location="cpu", weights_only=True)
    except Exception:
        checkpoint = torch.load(weight_path, map_location="cpu", weights_only=False)
    state_dict = _extract_state_dict(checkpoint)
    model.load_state_dict(state_dict, strict=True)
    model.eval()
    return model, target_layer


def _torch_onnx_export(
    wrapper: nn.Module,
    dummy_input: torch.Tensor,
    output_path: Path,
    input_names: list[str],
    output_names: list[str],
) -> None:
    """Export via legacy TorchScript ONNX exporter (single self-contained file)."""
    dynamic_axes: dict[str, dict[int, str]] = {
        name: {0: "batch_size"} for name in [*input_names, *output_names]
    }
    export_kwargs: dict[str, Any] = {
        "input_names": input_names,
        "output_names": output_names,
        "dynamic_axes": dynamic_axes,
        "opset_version": OPSET_VERSION,
        "do_constant_folding": True,
    }
    sig = inspect.signature(torch.onnx.export)
    if "dynamo" in sig.parameters:
        export_kwargs["dynamo"] = False
    if "external_data" in sig.parameters:
        export_kwargs["external_data"] = False

    with torch.no_grad():
        torch.onnx.export(wrapper, (dummy_input,), str(output_path), **export_kwargs)


def export_all_models() -> dict[str, tuple[nn.Module, nn.Module]]:
    """Export MobileNetV2, ResNet-50, and VGG-16 to backend/weights_onnx/."""
    ONNX_DIR.mkdir(parents=True, exist_ok=True)
    dummy_input = torch.randn(1, 3, INPUT_SIZE[0], INPUT_SIZE[1], dtype=torch.float32)
    loaded_torch_models: dict[str, tuple[nn.Module, nn.Module]] = {}

    # 1. MobileNetV2 (FP32)
    print("[1/3] Exporting MobileNetV2 (FP32)...")
    mn_model, mn_target = load_pytorch_model("mobilenetv2")
    loaded_torch_models["mobilenetv2"] = (mn_model, mn_target)
    mn_wrapper = MobileNetV2ExportWrapper(mn_model).eval()
    mn_onnx_path = ONNX_DIR / "best_mobilenetv2.onnx"
    _torch_onnx_export(
        mn_wrapper,
        dummy_input,
        mn_onnx_path,
        input_names=["input"],
        output_names=["logits", "feature_map"],
    )
    onnx.checker.check_model(str(mn_onnx_path))

    mn_fc = mn_model.classifier[1]
    np.savez(
        ONNX_DIR / "best_mobilenetv2_gradcam.npz",
        fc_weight=mn_fc.weight.detach().cpu().numpy().astype(np.float32),
        fc_bias=mn_fc.bias.detach().cpu().numpy().astype(np.float32),
    )

    # 2. ResNet-50 (FP32)
    print("[2/3] Exporting ResNet-50 (FP32)...")
    rn_model, rn_target = load_pytorch_model("resnet50")
    loaded_torch_models["resnet50"] = (rn_model, rn_target)
    rn_wrapper = ResNet50ExportWrapper(rn_model).eval()
    rn_onnx_path = ONNX_DIR / "best_resnet50.onnx"
    _torch_onnx_export(
        rn_wrapper,
        dummy_input,
        rn_onnx_path,
        input_names=["input"],
        output_names=["logits", "feature_map"],
    )
    onnx.checker.check_model(str(rn_onnx_path))

    rn_fc = rn_model.fc
    np.savez(
        ONNX_DIR / "best_resnet50_gradcam.npz",
        fc_weight=rn_fc.weight.detach().cpu().numpy().astype(np.float32),
        fc_bias=rn_fc.bias.detach().cpu().numpy().astype(np.float32),
    )

    # 3. VGG-16 (Weight-only FP16 + shared Cast->FP32 for CPU EP, ~256 MB, NO .npz needed)
    print("[3/3] Exporting VGG-16 (Weight-only FP16 + in-graph classifier backward, no .npz)...")
    vgg_model, vgg_target = load_pytorch_model("vgg16")
    loaded_torch_models["vgg16"] = (vgg_model, vgg_target)
    vgg_wrapper = VGG16ExportWrapper(vgg_model).eval()
    vgg_fp32_tmp = ONNX_DIR / "_tmp_best_vgg16_fp32.onnx"
    vgg_onnx_path = ONNX_DIR / "best_vgg16.onnx"
    legacy_vgg_npz = ONNX_DIR / "best_vgg16_gradcam.npz"

    try:
        _torch_onnx_export(
            vgg_wrapper,
            dummy_input,
            vgg_fp32_tmp,
            input_names=["input"],
            output_names=["logits", "feature_map", "d_pooled"],
        )
        vgg_proto = onnx.load(str(vgg_fp32_tmp))
        vgg_proto_fp16, n_conv = compress_weights_to_fp16_cpu_safe(vgg_proto, min_numel=1024)
        onnx.save(vgg_proto_fp16, str(vgg_onnx_path))
        onnx.checker.check_model(str(vgg_onnx_path))

        # Verify shared weight reuse (each large weight stored once as FP16 + 1 Cast->FP32)
        cast_consumers: dict[str, int] = {}
        for node in vgg_proto_fp16.graph.node:
            if node.op_type == "Cast" and node.output and node.output[0].endswith("__fp32"):
                cast_consumers[node.output[0]] = 0
        for node in vgg_proto_fp16.graph.node:
            for inp in node.input:
                if inp in cast_consumers:
                    cast_consumers[inp] += 1
        shared_weights = [k for k, cnt in cast_consumers.items() if cnt >= 2]
        print(
            f"      -> Converted {n_conv} VGG-16 FP32 weight tensors to FP16 "
            f"(1 Cast->FP32 each; {len(shared_weights)} shared by forward & backward)."
        )
    finally:
        if vgg_fp32_tmp.exists():
            vgg_fp32_tmp.unlink()

    # Remove legacy VGG-16 .npz if present (no longer needed!)
    if legacy_vgg_npz.exists():
        legacy_vgg_npz.unlink()
        print("      -> Removed obsolete best_vgg16_gradcam.npz.")

    return loaded_torch_models


# ---------------------------------------------------------------------------
# Validation: PyTorch (.pth) vs ONNX Runtime CPU (.onnx) softmax & Grad-CAM
# ---------------------------------------------------------------------------

def _softmax_np(logits_1d: np.ndarray) -> np.ndarray:
    shifted = logits_1d - np.max(logits_1d)
    exps = np.exp(shifted)
    return exps / np.sum(exps)


def _normalize_cam(cam: np.ndarray) -> np.ndarray:
    cam_pos = np.maximum(cam.astype(np.float32), 0.0)
    cmin = float(cam_pos.min())
    cmax = float(cam_pos.max())
    if cmax > cmin:
        return (cam_pos - cmin) / (cmax - cmin)
    return np.zeros_like(cam_pos, dtype=np.float32)


def compute_torch_probs_and_cam(
    model: nn.Module, target_layer: nn.Module, input_tensor: torch.Tensor
) -> tuple[np.ndarray, int, np.ndarray]:
    activations: list[torch.Tensor] = []
    gradients: list[torch.Tensor] = []

    fwd_h = target_layer.register_forward_hook(lambda _m, _i, o: activations.append(o.detach()))
    bwd_h = target_layer.register_full_backward_hook(
        lambda _m, _gi, go: gradients.append(go[0].detach()) if go and go[0] is not None else None
    )
    try:
        model.eval()
        model.zero_grad(set_to_none=True)
        with torch.enable_grad():
            logits = model(input_tensor)
        probs = F.softmax(logits.detach(), dim=1)[0].cpu().numpy()
        pred_idx = int(np.argmax(probs))
        logits[0, pred_idx].backward()

        act = activations[0]
        grad = gradients[0]
        weights = grad.mean(dim=(2, 3), keepdim=True)
        cam = F.relu((weights * act).sum(dim=1)[0]).cpu().numpy()
        return probs, pred_idx, _normalize_cam(cam)
    finally:
        fwd_h.remove()
        bwd_h.remove()
        model.zero_grad(set_to_none=True)


def compute_numpy_gradcam_gap(
    feature_map: np.ndarray, fc_weight: np.ndarray, pred_idx: int
) -> np.ndarray:
    """Exact Grad-CAM for GAP + Linear heads (MobileNetV2, ResNet-50)."""
    fmap = feature_map[0].astype(np.float32)  # [C, H, W]
    h, w = fmap.shape[1], fmap.shape[2]
    weights = fc_weight[pred_idx].astype(np.float32) / float(h * w)  # [C]
    cam = np.tensordot(weights, fmap, axes=(0, 0))  # [H, W]
    return _normalize_cam(cam)


def compute_numpy_gradcam_vgg16_from_dpooled(
    feature_map: np.ndarray,
    d_pooled: np.ndarray,
) -> np.ndarray:
    """Finish exact VGG-16 Grad-CAM backward through MaxPool2d(2,2) & ReLU (no .npz needed)."""
    d_pool = d_pooled[0].astype(np.float32)  # [512, 7, 7]

    # Backprop through MaxPool2d(2, 2) on ReLU(features[-3])
    a_conv = feature_map[0].astype(np.float32)  # [512, 14, 14]
    a_relu = np.maximum(a_conv, 0.0)
    patches = a_relu.reshape(512, 7, 2, 7, 2).transpose(0, 1, 3, 2, 4).reshape(512, 7, 7, 4)
    argmax_idx = np.argmax(patches, axis=-1)  # [512, 7, 7]

    d_patches = np.zeros_like(patches, dtype=np.float32)
    c_idx, h_idx, w_idx = np.indices((512, 7, 7))
    d_patches[c_idx, h_idx, w_idx, argmax_idx] = d_pool
    d_relu = d_patches.reshape(512, 7, 7, 2, 2).transpose(0, 1, 3, 2, 4).reshape(512, 14, 14)

    # Backprop through features[-2] ReLU
    d_conv = d_relu * (a_conv > 0.0)
    weights = d_conv.mean(axis=(1, 2))  # [512]
    cam = np.tensordot(weights, a_conv, axes=(0, 0))  # [14, 14]
    return _normalize_cam(cam)


def load_validation_samples(preprocessor: CXRModelService) -> list[tuple[str, torch.Tensor]]:
    """Load up to 3 real cached CXR test images (1 per class if available), else synthetic."""
    samples: list[tuple[str, torch.Tensor]] = []

    if DRIVE_CACHE_DIR.is_dir():
        manifest_by_id: dict[str, dict[str, Any]] = {}
        if MANIFEST_PATH.is_file():
            try:
                data = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
                for item in data.get("items", []):
                    fid = item.get("drive_file_id")
                    if fid:
                        manifest_by_id[str(fid)] = item
            except Exception:
                pass

        by_class: dict[str, tuple[str, Path]] = {}
        other_files: list[tuple[str, Path]] = []
        for bin_file in sorted(DRIVE_CACHE_DIR.glob("*.bin")):
            fid = bin_file.stem
            meta = manifest_by_id.get(fid)
            if meta:
                gt = str(meta.get("ground_truth", "Unknown"))
                label = f"{meta.get('case_code', fid)} ({meta.get('filename', bin_file.name)}, GT={gt})"
                if gt in CLASS_NAMES and gt not in by_class:
                    by_class[gt] = (label, bin_file)
                else:
                    other_files.append((label, bin_file))
            else:
                other_files.append((bin_file.name, bin_file))

        chosen = [by_class[c] for c in CLASS_NAMES if c in by_class]
        for entry in other_files:
            if len(chosen) >= 3:
                break
            chosen.append(entry)

        for label, path in chosen[:3]:
            try:
                img = Image.open(io.BytesIO(path.read_bytes()))
                tensor, _, _ = preprocessor.preprocess_image(img)
                samples.append((label, tensor))
            except Exception:
                continue

    # Deterministic grayscale CXR-like fallback samples if < 3 cached real images exist
    rng = np.random.default_rng(42)
    while len(samples) < 3:
        idx = len(samples) + 1
        base = rng.integers(25, 225, size=(224, 224), dtype=np.uint8)
        img = Image.fromarray(base, mode="L")
        tensor, _, _ = preprocessor.preprocess_image(img)
        samples.append((f"Synthetic_Grayscale_Sample_{idx}", tensor))

    return samples


def run_validation(loaded_torch_models: dict[str, tuple[nn.Module, nn.Module]]) -> None:
    print("\n" + "=" * 78)
    print("RINGKASAN UKURAN FILE EKSPOR (backend/weights_onnx/)")
    print("=" * 78)
    model_files: list[tuple[str, str, str | None]] = [
        ("mobilenetv2", "best_mobilenetv2.onnx", "best_mobilenetv2_gradcam.npz"),
        ("resnet50", "best_resnet50.onnx", "best_resnet50_gradcam.npz"),
        ("vgg16", "best_vgg16.onnx", None),
    ]
    total_dir_bytes = sum(p.stat().st_size for p in ONNX_DIR.iterdir() if p.is_file())
    total_dir_mb = total_dir_bytes / (1024 * 1024)

    for key, onnx_name, npz_name in model_files:
        pth_path = WEIGHTS_DIR / MODEL_SPECS[key].weight_filename
        onnx_path = ONNX_DIR / onnx_name
        pth_mb = pth_path.stat().st_size / (1024 * 1024)
        onnx_mb = onnx_path.stat().st_size / (1024 * 1024)
        if npz_name is not None:
            npz_mb = (ONNX_DIR / npz_name).stat().st_size / (1024 * 1024)
            npz_col = f"{npz_mb:6.2f} MB"
        else:
            npz_col = " (tanpa .npz)"
        flag = ""
        if key == "vgg16":
            flag = " [OK < 270 MB]" if onnx_mb < 270.0 else " [PERINGATAN >= 270 MB]"
        print(
            f"  {MODEL_SPECS[key].display_name:12s} | .pth: {pth_mb:6.2f} MB | "
            f".onnx: {onnx_mb:6.2f} MB{flag} | .npz: {npz_col}"
        )
    total_flag = "[OK < 400 MB]" if total_dir_mb < 400.0 else "[PERINGATAN >= 400 MB]"
    print("-" * 78)
    print(f"  TOTAL seluruh file di backend/weights_onnx/: {total_dir_mb:.2f} MB {total_flag}")

    preprocessor = CXRModelService(weights_dir=WEIGHTS_DIR)
    samples = load_validation_samples(preprocessor)

    print("\n" + "=" * 78)
    print("VALIDASI PARITAS PYTORCH (.pth) vs ONNX RUNTIME CPU (.onnx)")
    print("=" * 78)
    print(f"onnxconverter-common tersedia : {HAS_ONNXCONVERTER}")
    print(f"ONNX Runtime version          : {ort.__version__}")
    print(f"Jumlah sampel uji             : {len(samples)}")
    for idx, (label, _) in enumerate(samples, start=1):
        print(f"  Sampel {idx}: {label}")

    all_predictions_match = True
    for key, onnx_name, npz_name in model_files:
        spec = MODEL_SPECS[key]
        torch_model, target_layer = loaded_torch_models[key]
        session = ort.InferenceSession(
            str(ONNX_DIR / onnx_name),
            providers=["CPUExecutionProvider"],
        )
        gradcam_npz = dict(np.load(ONNX_DIR / npz_name)) if npz_name is not None else None

        max_prob_diff_overall = 0.0
        max_cam_diff_overall = 0.0
        print(f"\n--- {spec.display_name} ({onnx_name}) ---")

        for s_idx, (sample_label, tensor) in enumerate(samples, start=1):
            pt_probs, pt_idx, pt_cam = compute_torch_probs_and_cam(
                torch_model, target_layer, tensor
            )
            ort_outputs = session.run(None, {"input": tensor.numpy()})
            ort_logits = ort_outputs[0][0]
            ort_probs = _softmax_np(ort_logits)
            ort_idx = int(np.argmax(ort_probs))

            if key in ("mobilenetv2", "resnet50"):
                assert gradcam_npz is not None
                ort_cam = compute_numpy_gradcam_gap(
                    ort_outputs[1], gradcam_npz["fc_weight"], ort_idx
                )
            else:
                ort_cam = compute_numpy_gradcam_vgg16_from_dpooled(
                    ort_outputs[1], ort_outputs[2]
                )

            prob_diff = float(np.max(np.abs(pt_probs - ort_probs)))
            cam_diff = float(np.max(np.abs(pt_cam - ort_cam)))
            max_prob_diff_overall = max(max_prob_diff_overall, prob_diff)
            max_cam_diff_overall = max(max_cam_diff_overall, cam_diff)

            match_str = "COCOK" if pt_idx == ort_idx else "BEDA!"
            if pt_idx != ort_idx:
                all_predictions_match = False

            print(
                f"  [Sampel {s_idx}] {sample_label}\n"
                f"    PyTorch : {CLASS_NAMES[pt_idx]:12s} ({pt_probs[pt_idx]*100:6.2f}%) "
                f"| probs={[round(float(p)*100, 3) for p in pt_probs]}\n"
                f"    ONNX CPU: {CLASS_NAMES[ort_idx]:12s} ({ort_probs[ort_idx]*100:6.2f}%) "
                f"| probs={[round(float(p)*100, 3) for p in ort_probs]} [{match_str}]\n"
                f"    Max |Δprob|: {prob_diff:.6f} ({prob_diff*100:.4f}%) "
                f"| Max |ΔGrad-CAM|: {cam_diff:.6f}"
            )

        print(
            f"  => Ringkasan {spec.display_name}: "
            f"Max |Δprob| = {max_prob_diff_overall:.6f} ({max_prob_diff_overall*100:.4f}%), "
            f"Max |ΔGrad-CAM| = {max_cam_diff_overall:.6f}"
        )

    print("\n" + "=" * 78)
    print(
        "STATUS VALIDASI KESELURUHAN: "
        + ("SEMUA PREDIKSI COCOK 100%" if all_predictions_match else "ADA PERBEDAAN PREDIKSI!")
    )
    print("=" * 78)


def main() -> None:
    loaded_torch_models = export_all_models()
    run_validation(loaded_torch_models)


if __name__ == "__main__":
    main()
