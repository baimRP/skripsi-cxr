"""FastAPI backend for 3-class Chest X-Ray classification, Grad-CAM, and Google Drive dataset proxy."""

from __future__ import annotations

import asyncio
from collections import OrderedDict
from contextlib import asynccontextmanager
import io
import json
import os
from pathlib import Path
import re
import tempfile
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, Header, HTTPException, Query, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
import httpx
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field

try:
    from .model_service import (
        CLASS_NAMES,
        CXRModelService,
        InvalidCXRImageError,
        MEDICAL_DISCLAIMER,
        normalize_model_name,
        validate_cxr_image,
    )
except ImportError:
    from model_service import (
        CLASS_NAMES,
        CXRModelService,
        InvalidCXRImageError,
        MEDICAL_DISCLAIMER,
        normalize_model_name,
        validate_cxr_image,
    )

BACKEND_DIR = Path(__file__).resolve().parent
ENV_PATH = BACKEND_DIR / ".env"
MANIFEST_PATH = BACKEND_DIR / "data" / "kaggle_test_manifest.json"
if os.getenv("VERCEL"):
    DRIVE_CACHE_DIR = Path(tempfile.gettempdir()) / "cxr_drive_cache"
else:
    DRIVE_CACHE_DIR = BACKEND_DIR / "data" / "drive_cache"
THUMB_CACHE_DIR = DRIVE_CACHE_DIR / "thumbs"
DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files"

DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg"}
ALLOWED_CONTENT_TYPES = {"image/png", "image/jpeg", "image/jpg"}
MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024  # 15 MB
DRIVE_FILE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{10,128}$")
MEMORY_CACHE_MAX_ITEMS = 96
THUMB_MEMORY_CACHE_MAX_ITEMS = 300

FOLDER_CLASS_MAP: dict[str, str] = {
    "normal": "Normal",
    "pneumonia": "Pneumonia",
    "tuberkulosis": "Tuberkulosis",
    "tuberculosis": "Tuberkulosis",
    "tb": "Tuberkulosis",
}

load_dotenv(ENV_PATH)

model_service = CXRModelService()
_drive_memory_cache: OrderedDict[str, tuple[bytes, str]] = OrderedDict()
_thumb_memory_cache: OrderedDict[str, tuple[bytes, str]] = OrderedDict()
_inflight_locks: dict[str, asyncio.Lock] = {}
_local_dataset_index: dict[tuple[str, str], Path] = {}
_manifest_lookup_by_id: dict[str, dict[str, Any]] = {}
_http_client: httpx.AsyncClient | None = None


class AnalyzeDriveFileRequest(BaseModel):
    file_id: str = Field(..., min_length=10, max_length=128)
    mode: str = Field(default="compare")
    model_name: str = Field(default="mobilenetv2")
    filename: str | None = Field(default=None)


def _refresh_manifest_lookup() -> None:
    _manifest_lookup_by_id.clear()
    if not MANIFEST_PATH.is_file():
        return
    try:
        with MANIFEST_PATH.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        items = data.get("items", []) if isinstance(data, dict) else []
        for item in items:
            fid = item.get("drive_file_id")
            if fid:
                _manifest_lookup_by_id[str(fid)] = item
    except Exception:
        pass


def _refresh_local_dataset_index() -> None:
    _local_dataset_index.clear()
    local_dir_raw = os.getenv("LOCAL_TEST_DATASET_DIR", "").strip()
    if not local_dir_raw:
        return
    local_dir = Path(local_dir_raw).expanduser()
    if not local_dir.is_dir():
        return
    for sub in local_dir.iterdir():
        if not sub.is_dir():
            continue
        cls = FOLDER_CLASS_MAP.get(sub.name.strip().lower())
        if not cls:
            continue
        for entry in sub.iterdir():
            if entry.is_file() and entry.suffix.lower() in ALLOWED_EXTENSIONS:
                _local_dataset_index[(cls, entry.name.lower())] = entry


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _http_client
    load_dotenv(ENV_PATH, override=False)
    try:
        DRIVE_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        THUMB_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    except OSError:
        pass
    _refresh_manifest_lookup()
    _refresh_local_dataset_index()
    _http_client = httpx.AsyncClient(
        follow_redirects=True,
        timeout=30.0,
        headers={"User-Agent": DEFAULT_USER_AGENT},
        limits=httpx.Limits(max_connections=30, max_keepalive_connections=15),
    )
    # Sequential Lazy Loading: no models are loaded at startup so cold starts & health checks stay instant
    model_service.load_all_models()
    try:
        yield
    finally:
        if _http_client is not None:
            await _http_client.aclose()
            _http_client = None


app = FastAPI(
    title="CXR Skripsi Classification & Grad-CAM API",
    description=(
        "Backend inferensi ONNX Runtime, visualisasi Grad-CAM NumPy, dan proxy dataset uji "
        "Google Drive untuk klasifikasi citra rontgen dada (Normal, Pneumonia, "
        "Tuberkulosis) menggunakan VGG-16, ResNet-50, dan MobileNetV2."
    ),
    version="2.0.0",
    lifespan=lifespan,
)

def _build_cors_config() -> tuple[list[str], str | None, bool]:
    """Build CORS origins from ALLOWED_ORIGINS / FRONTEND_URL env vars + local dev + *.vercel.app."""
    default_origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ]
    raw_allowed = os.getenv("ALLOWED_ORIGINS", "").strip()
    raw_frontend = os.getenv("FRONTEND_URL", "").strip()
    env_origins = [
        o.strip().rstrip("/")
        for chunk in (raw_allowed, raw_frontend)
        for o in chunk.split(",")
        if o.strip()
    ]

    if "*" in env_origins:
        return ["*"], None, False

    merged: list[str] = []
    for origin in [*default_origins, *env_origins]:
        if origin not in merged:
            merged.append(origin)

    vercel_regex = r"^https://([a-zA-Z0-9-]+\.)*vercel\.app$"
    return merged, vercel_regex, True


_cors_origins, _cors_origin_regex, _cors_allow_credentials = _build_cors_config()

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_origin_regex=_cors_origin_regex,
    allow_credentials=_cors_allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _get_drive_api_key_optional() -> str:
    api_key = os.getenv("GOOGLE_DRIVE_API_KEY", "").strip()
    if not api_key:
        load_dotenv(ENV_PATH, override=False)
        api_key = os.getenv("GOOGLE_DRIVE_API_KEY", "").strip()
    return api_key


def _validate_drive_file_id(file_id: str) -> str:
    cleaned = file_id.strip()
    if not DRIVE_FILE_ID_RE.match(cleaned):
        raise HTTPException(
            status_code=400,
            detail="Format Google Drive file_id tidak valid.",
        )
    return cleaned


def _detect_image_media_type(raw_bytes: bytes, header_content_type: str | None = None) -> str:
    if raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if raw_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if raw_bytes.startswith(b"RIFF") and raw_bytes[8:12] == b"WEBP":
        return "image/webp"
    if header_content_type:
        base = header_content_type.split(";")[0].strip().lower()
        if base.startswith("image/"):
            return base
    return "application/octet-stream"


def _put_lru(
    cache: OrderedDict[str, tuple[bytes, str]],
    max_items: int,
    key: str,
    raw_bytes: bytes,
    content_type: str,
) -> None:
    cache[key] = (raw_bytes, content_type)
    cache.move_to_end(key)
    while len(cache) > max_items:
        cache.popitem(last=False)


def _read_disk_entry(cache_dir: Path, file_id: str) -> tuple[bytes, str] | None:
    bin_path = cache_dir / f"{file_id}.bin"
    meta_path = cache_dir / f"{file_id}.meta"
    if not bin_path.is_file():
        return None
    try:
        raw_bytes = bin_path.read_bytes()
        if not raw_bytes:
            return None
        content_type = (
            meta_path.read_text(encoding="utf-8").strip()
            if meta_path.is_file()
            else _detect_image_media_type(raw_bytes)
        )
        return raw_bytes, content_type
    except OSError:
        return None


def _write_disk_entry(cache_dir: Path, file_id: str, raw_bytes: bytes, content_type: str) -> None:
    try:
        cache_dir.mkdir(parents=True, exist_ok=True)
        (cache_dir / f"{file_id}.bin").write_bytes(raw_bytes)
        (cache_dir / f"{file_id}.meta").write_text(content_type, encoding="utf-8")
    except OSError:
        pass


def _read_local_dataset_mirror(file_id: str) -> tuple[bytes, str] | None:
    if not _local_dataset_index:
        return None
    meta = _manifest_lookup_by_id.get(file_id)
    if not meta:
        return None
    gt = str(meta.get("ground_truth") or "")
    fname = str(meta.get("filename") or "").lower()
    local_path = _local_dataset_index.get((gt, fname))
    if not local_path or not local_path.is_file():
        return None
    try:
        raw_bytes = local_path.read_bytes()
        return raw_bytes, _detect_image_media_type(raw_bytes)
    except OSError:
        return None


def _get_lock(lock_key: str) -> asyncio.Lock:
    lock = _inflight_locks.get(lock_key)
    if lock is None:
        lock = asyncio.Lock()
        _inflight_locks[lock_key] = lock
    return lock


def _make_jpeg_thumbnail_from_bytes(raw_bytes: bytes, max_side: int = 160) -> tuple[bytes, str]:
    img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    img.thumbnail((max_side, max_side), Image.Resampling.BILINEAR)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=82)
    return buf.getvalue(), "image/jpeg"


async def _http_get(
    url: str,
    params: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
) -> httpx.Response:
    if _http_client is not None:
        return await _http_client.get(url, params=params, headers=headers)
    async with httpx.AsyncClient(
        follow_redirects=True,
        timeout=30.0,
        headers={"User-Agent": DEFAULT_USER_AGENT},
    ) as tmp_client:
        return await tmp_client.get(url, params=params, headers=headers)


async def _fetch_drive_thumbnail_bytes(file_id: str) -> tuple[bytes, str, bool]:
    """Fetch fast lightweight thumbnail (~6 KB) via CDN without consuming Drive alt=media quota."""
    clean_id = _validate_drive_file_id(file_id)

    cached_mem = _thumb_memory_cache.get(clean_id)
    if cached_mem is not None:
        _thumb_memory_cache.move_to_end(clean_id)
        return cached_mem[0], cached_mem[1], True

    cached_disk = await run_in_threadpool(_read_disk_entry, THUMB_CACHE_DIR, clean_id)
    if cached_disk is not None:
        _put_lru(_thumb_memory_cache, THUMB_MEMORY_CACHE_MAX_ITEMS, clean_id, *cached_disk)
        return cached_disk[0], cached_disk[1], True

    # If full original is already cached locally or on disk mirror, derive thumbnail instantaneously
    local_orig = _drive_memory_cache.get(clean_id)
    if local_orig is None:
        local_orig = await run_in_threadpool(_read_disk_entry, DRIVE_CACHE_DIR, clean_id)
    if local_orig is None:
        local_orig = await run_in_threadpool(_read_local_dataset_mirror, clean_id)
    if local_orig is not None:
        thumb_bytes, thumb_ct = await run_in_threadpool(_make_jpeg_thumbnail_from_bytes, local_orig[0])
        _put_lru(_thumb_memory_cache, THUMB_MEMORY_CACHE_MAX_ITEMS, clean_id, thumb_bytes, thumb_ct)
        await run_in_threadpool(_write_disk_entry, THUMB_CACHE_DIR, clean_id, thumb_bytes, thumb_ct)
        return thumb_bytes, thumb_ct, False

    lock = _get_lock(f"thumb:{clean_id}")
    async with lock:
        cached_mem = _thumb_memory_cache.get(clean_id)
        if cached_mem is not None:
            return cached_mem[0], cached_mem[1], True

        thumb_urls = [
            f"https://lh3.googleusercontent.com/d/{clean_id}=w200",
            f"https://drive.google.com/thumbnail?id={clean_id}&sz=w200",
        ]
        last_status = 502
        for url in thumb_urls:
            try:
                resp = await _http_get(url)
                last_status = resp.status_code
                if resp.status_code == 200 and resp.content:
                    ct = _detect_image_media_type(resp.content, resp.headers.get("content-type"))
                    if ct.startswith("image/"):
                        _put_lru(
                            _thumb_memory_cache,
                            THUMB_MEMORY_CACHE_MAX_ITEMS,
                            clean_id,
                            resp.content,
                            ct,
                        )
                        await run_in_threadpool(
                            _write_disk_entry, THUMB_CACHE_DIR, clean_id, resp.content, ct
                        )
                        return resp.content, ct, False
            except httpx.HTTPError:
                continue

        raise HTTPException(
            status_code=404 if last_status == 404 else 502,
            detail=f"Gagal memuat thumbnail Google Drive (HTTP {last_status}).",
        )


async def _fetch_drive_image_bytes(
    file_id: str,
    bearer_auth: str | None = None,
) -> tuple[bytes, str, bool]:
    """Fetch 100% original unmodified image bytes with multi-source anti-403 fallback and coalescing."""
    clean_id = _validate_drive_file_id(file_id)

    # 1. In-memory LRU cache (0 ms)
    cached_mem = _drive_memory_cache.get(clean_id)
    if cached_mem is not None:
        _drive_memory_cache.move_to_end(clean_id)
        return cached_mem[0], cached_mem[1], True

    # 2. Disk cache (1 ms)
    cached_disk = await run_in_threadpool(_read_disk_entry, DRIVE_CACHE_DIR, clean_id)
    if cached_disk is not None:
        _put_lru(_drive_memory_cache, MEMORY_CACHE_MAX_ITEMS, clean_id, *cached_disk)
        return cached_disk[0], cached_disk[1], True

    # 3. Optional local dataset mirror if LOCAL_TEST_DATASET_DIR is configured (1 ms)
    local_mirror = await run_in_threadpool(_read_local_dataset_mirror, clean_id)
    if local_mirror is not None:
        _put_lru(_drive_memory_cache, MEMORY_CACHE_MAX_ITEMS, clean_id, *local_mirror)
        return local_mirror[0], local_mirror[1], True

    # Coalesce concurrent requests for the same file_id so Drive is contacted at most once
    lock = _get_lock(f"orig:{clean_id}")
    async with lock:
        cached_mem = _drive_memory_cache.get(clean_id)
        if cached_mem is not None:
            return cached_mem[0], cached_mem[1], True

        api_key = _get_drive_api_key_optional()
        candidates: list[tuple[str, dict[str, Any] | None, dict[str, str] | None]] = []

        # If caller forwarded user's OAuth Bearer token, Drive API v3 uses user quota (no anon 403)
        if bearer_auth and bearer_auth.lower().startswith("bearer "):
            candidates.append(
                (
                    f"{DRIVE_FILES_URL}/{clean_id}",
                    {"alt": "media"},
                    {"Authorization": bearer_auth},
                )
            )

        # Primary public original download (uncompressed raw bytes, avoids alt=media API key 403 wall)
        candidates.append(
            (
                "https://drive.usercontent.google.com/download",
                {"id": clean_id, "export": "download", "confirm": "t"},
                None,
            )
        )

        # Secondary: full-resolution Google CDN endpoint (=s0)
        candidates.append(
            (f"https://lh3.googleusercontent.com/d/{clean_id}=s0", None, None)
        )

        # Tertiary: Drive API v3 with API key
        if api_key:
            candidates.append(
                (
                    f"{DRIVE_FILES_URL}/{clean_id}",
                    {"alt": "media", "key": api_key},
                    None,
                )
            )

        last_status = 502
        last_error: str | None = None

        for url, params, extra_headers in candidates:
            try:
                resp = await _http_get(url, params=params, headers=extra_headers)
                last_status = resp.status_code
                if resp.status_code == 200 and resp.content:
                    ct = _detect_image_media_type(resp.content, resp.headers.get("content-type"))
                    if ct.startswith("image/"):
                        _put_lru(
                            _drive_memory_cache,
                            MEMORY_CACHE_MAX_ITEMS,
                            clean_id,
                            resp.content,
                            ct,
                        )
                        await run_in_threadpool(
                            _write_disk_entry, DRIVE_CACHE_DIR, clean_id, resp.content, ct
                        )
                        return resp.content, ct, False
                elif resp.status_code == 404:
                    last_error = "Berkas Google Drive tidak ditemukan atau tidak bersifat publik."
            except httpx.HTTPError as exc:
                last_error = str(exc)
                continue

        if last_status == 404:
            raise HTTPException(
                status_code=404,
                detail=last_error
                or f"Berkas Google Drive '{clean_id}' tidak ditemukan atau tidak bersifat publik.",
            )
        raise HTTPException(
            status_code=502,
            detail=f"Gagal mengunduh citra asli dari Google Drive (HTTP {last_status}). {last_error or ''}".strip(),
        )


def _lookup_filename_in_manifest(file_id: str) -> str | None:
    meta = _manifest_lookup_by_id.get(file_id)
    if meta and meta.get("filename"):
        return str(meta["filename"])
    if not MANIFEST_PATH.is_file():
        return None
    _refresh_manifest_lookup()
    meta = _manifest_lookup_by_id.get(file_id)
    return str(meta["filename"]) if meta and meta.get("filename") else None


def _validate_and_load_image(
    filename: str | None,
    content_type: str | None,
    raw_bytes: bytes,
) -> Image.Image:
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="File gambar kosong.")

    if len(raw_bytes) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Ukuran file terlalu besar. Maksimal 15 MB.",
        )

    ext = Path(filename or "").suffix.lower()
    if ext and ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Format berkas tidak didukung. Unggah citra berformat PNG atau JPG/JPEG.",
        )

    if content_type and content_type.lower() not in ALLOWED_CONTENT_TYPES and not ext:
        raise HTTPException(
            status_code=400,
            detail="Tipe konten tidak didukung. Gunakan citra PNG atau JPG/JPEG.",
        )

    try:
        image = Image.open(io.BytesIO(raw_bytes))
        image.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Berkas tidak dapat dibaca sebagai citra yang valid: {exc}",
        ) from exc

    return image


async def _run_inference_pipeline(
    pil_image: Image.Image,
    filename: str | None,
    mode: str,
    model_name: str,
) -> dict[str, Any]:
    """Shared validation, preprocessing, inference, and Grad-CAM pipeline."""
    normalized_mode = mode.strip().lower()
    if normalized_mode not in {"single", "compare"}:
        raise HTTPException(
            status_code=400,
            detail="Parameter 'mode' harus bernilai 'single' atau 'compare'.",
        )

    orig_width, orig_height = pil_image.size

    try:
        warnings = await run_in_threadpool(validate_cxr_image, pil_image)
    except InvalidCXRImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    input_tensor, resized_rgb, original_b64 = await run_in_threadpool(
        model_service.preprocess_image, pil_image
    )

    if normalized_mode == "single":
        try:
            canonical_model = normalize_model_name(model_name)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        try:
            result = await run_in_threadpool(
                model_service.predict_single,
                canonical_model,
                input_tensor,
                resized_rgb,
                original_b64,
            )
        except RuntimeError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc

        return {
            "mode": "single",
            "device": str(model_service.device),
            "filename": filename,
            "original_dimensions": {"width": orig_width, "height": orig_height},
            "original_image_base64": original_b64,
            "result": result,
            "results": [result],
            "consensus": None,
            "warnings": warnings,
            "disclaimer": MEDICAL_DISCLAIMER,
        }

    # Compare mode: run VGG-16, ResNet-50, and MobileNetV2 sequentially on the same image
    try:
        results, consensus = await run_in_threadpool(
            model_service.predict_compare,
            input_tensor,
            resized_rgb,
            original_b64,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return {
        "mode": "compare",
        "device": str(model_service.device),
        "filename": filename,
        "original_dimensions": {"width": orig_width, "height": orig_height},
        "original_image_base64": original_b64,
        "result": None,
        "results": results,
        "consensus": consensus,
        "warnings": warnings,
        "disclaimer": MEDICAL_DISCLAIMER,
    }


@app.get("/")
async def root_status() -> dict[str, Any]:
    """Fast root health endpoint for Vercel & uptime monitors (does not load models)."""
    return {
        "status": "ok",
        "service": "cxr-skripsi-onnx-api",
        "runtime": "onnxruntime",
        "lazy_loading": True,
        "health_endpoint": "/api/health",
    }


@app.get("/health")
@app.get("/api/health")
async def health_check() -> dict[str, Any]:
    """Return status of configured models, active runtime, and model file sizes in MB."""
    return model_service.get_health_info()


@app.post("/api/predict")
async def predict(
    file: UploadFile = File(...),
    mode: str = Form("single"),
    model_name: str = Form("mobilenetv2"),
) -> dict[str, Any]:
    """Run CXR classification + Grad-CAM in 'single' or 'compare' mode."""
    raw_bytes = await file.read()
    pil_image = _validate_and_load_image(file.filename, file.content_type, raw_bytes)
    return await _run_inference_pipeline(pil_image, file.filename, mode, model_name)


@app.get("/api/default-dataset")
async def get_default_dataset() -> dict[str, Any]:
    """Return pre-computed Kaggle test dataset manifest and class count summary."""
    if not MANIFEST_PATH.is_file():
        return {
            "available": False,
            "message": (
                "Manifest dataset uji bawaan belum tersedia. Jalankan skrip "
                "'backend/build_drive_manifest.py' untuk membangun manifest."
            ),
            "generated_at": None,
            "total_items": 0,
            "class_counts": {cls: 0 for cls in CLASS_NAMES},
            "summary": None,
            "items": [],
        }

    def _read_manifest() -> dict[str, Any]:
        with MANIFEST_PATH.open("r", encoding="utf-8") as fh:
            return json.load(fh)

    try:
        manifest = await run_in_threadpool(_read_manifest)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Gagal membaca berkas manifest dataset uji: {exc}",
        ) from exc

    items = manifest.get("items", []) if isinstance(manifest, dict) else []
    class_counts = {cls: 0 for cls in CLASS_NAMES}
    for item in items:
        gt = item.get("ground_truth")
        if gt in class_counts:
            class_counts[gt] += 1

    return {
        "available": True,
        "message": None,
        "generated_at": manifest.get("generated_at") if isinstance(manifest, dict) else None,
        "source_folder_id": manifest.get("source_folder_id") if isinstance(manifest, dict) else None,
        "device": manifest.get("device") if isinstance(manifest, dict) else None,
        "total_items": len(items),
        "class_counts": class_counts,
        "summary": manifest.get("summary") if isinstance(manifest, dict) else None,
        "items": items,
    }


@app.get("/api/drive-image/{file_id}")
async def get_drive_image(
    file_id: str,
    thumb: bool = Query(default=False),
    authorization: str | None = Header(default=None),
) -> Response:
    """Proxy and cache CXR images from public Google Drive without CORS or 403 issues."""
    if thumb:
        raw_bytes, content_type, is_hit = await _fetch_drive_thumbnail_bytes(file_id)
    else:
        raw_bytes, content_type, is_hit = await _fetch_drive_image_bytes(
            file_id, bearer_auth=authorization
        )
    return Response(
        content=raw_bytes,
        media_type=content_type,
        headers={
            "Cache-Control": "public, max-age=86400",
            "X-Cache": "HIT" if is_hit else "MISS",
        },
    )


@app.post("/api/analyze-drive-file")
async def analyze_drive_file(
    payload: AnalyzeDriveFileRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    """Download original CXR from Google Drive and run the exact same inference + Grad-CAM pipeline."""
    raw_bytes, content_type, _ = await _fetch_drive_image_bytes(
        payload.file_id, bearer_auth=authorization
    )

    resolved_filename = payload.filename
    if not resolved_filename:
        resolved_filename = await run_in_threadpool(
            _lookup_filename_in_manifest, payload.file_id.strip()
        )
    if not resolved_filename:
        ext = ".jpg" if content_type == "image/jpeg" else ".png"
        resolved_filename = f"{payload.file_id.strip()}{ext}"

    pil_image = _validate_and_load_image(resolved_filename, content_type, raw_bytes)
    return await _run_inference_pipeline(
        pil_image, resolved_filename, payload.mode, payload.model_name
    )
