"""Resumable CLI script to index public Google Drive Kaggle CXR test images and run 3-model inference."""

from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime, timezone
import io
import json
import os
from pathlib import Path
import re
import sys
import time
from typing import Any

from dotenv import load_dotenv
import httpx
from PIL import Image

from model_service import CLASS_NAMES, CXRModelService

BACKEND_DIR = Path(__file__).resolve().parent
DEFAULT_ENV_PATH = BACKEND_DIR / ".env"
DEFAULT_OUTPUT_PATH = BACKEND_DIR / "data" / "kaggle_test_manifest.json"
DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files"

DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
DEFAULT_DOWNLOAD_DELAY_SECONDS = 1.5

FOLDER_CLASS_MAP: dict[str, str] = {
    "normal": "Normal",
    "pneumonia": "Pneumonia",
    "tuberkulosis": "Tuberkulosis",
    "tuberculosis": "Tuberkulosis",
    "tb": "Tuberkulosis",
}

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg"}
CASE_CODE_RE = re.compile(r"^TEST-(\d+)$")


def _normalize_class_folder(folder_name: str) -> str | None:
    return FOLDER_CLASS_MAP.get(folder_name.strip().lower())


def _drive_list_children(
    client: httpx.Client,
    parent_id: str,
    api_key: str,
    extra_query: str = "",
) -> list[dict[str, Any]]:
    """List all non-trashed children under a Drive folder with full nextPageToken pagination."""
    items: list[dict[str, Any]] = []
    page_token: str | None = None
    query = f"'{parent_id}' in parents and trashed = false"
    if extra_query:
        query = f"{query} and {extra_query}"

    while True:
        params: dict[str, Any] = {
            "q": query,
            "fields": "nextPageToken, files(id, name, mimeType, size)",
            "pageSize": 1000,
            "orderBy": "name",
            "key": api_key,
        }
        if page_token:
            params["pageToken"] = page_token

        resp = client.get(DRIVE_FILES_URL, params=params, timeout=30.0)
        if resp.status_code != 200:
            raise RuntimeError(
                f"Google Drive API error (HTTP {resp.status_code}): {resp.text[:300]}"
            )

        payload = resp.json()
        items.extend(payload.get("files", []))
        page_token = payload.get("nextPageToken")
        if not page_token:
            break

    return items


def _download_drive_file(
    client: httpx.Client,
    file_id: str,
    api_key: str,
    max_retries: int = 3,
) -> bytes:
    """Download raw original image bytes from public Google Drive with retry on transient errors."""
    url = f"{DRIVE_FILES_URL}/{file_id}"
    params = {"alt": "media", "key": api_key}

    last_error: Exception | None = None
    for attempt in range(1, max_retries + 1):
        try:
            resp = client.get(url, params=params, timeout=60.0)
            if resp.status_code == 200:
                return resp.content
            if resp.status_code in {429, 500, 502, 503, 504} and attempt < max_retries:
                wait_s = attempt * 2.5
                print(
                    f"  [retry {attempt}/{max_retries}] HTTP {resp.status_code} untuk {file_id}, menunggu {wait_s:.1f}s...",
                    flush=True,
                )
                time.sleep(wait_s)
                continue
            raise RuntimeError(
                f"Gagal mengunduh file {file_id} (HTTP {resp.status_code}): {resp.text[:200]}"
            )
        except httpx.HTTPError as exc:
            last_error = exc
            if attempt < max_retries:
                wait_s = attempt * 2.5
                print(
                    f"  [retry {attempt}/{max_retries}] Error jaringan ({exc}), menunggu {wait_s:.1f}s...",
                    flush=True,
                )
                time.sleep(wait_s)
                continue
            raise RuntimeError(f"Gagal mengunduh file {file_id}: {exc}") from exc

    raise RuntimeError(f"Gagal mengunduh file {file_id}: {last_error}")


def _index_local_images(local_dir: Path) -> dict[tuple[str, str], Path]:
    """Build a case-insensitive index of local images keyed by (canonical_class, filename_lower)."""
    if not local_dir.is_dir():
        raise FileNotFoundError(f"Folder lokal tidak ditemukan: {local_dir}")

    index: dict[tuple[str, str], Path] = {}
    counts: dict[str, int] = {cls: 0 for cls in CLASS_NAMES}

    for sub in sorted(local_dir.iterdir(), key=lambda p: p.name.lower()):
        if not sub.is_dir():
            continue
        canonical_class = _normalize_class_folder(sub.name)
        if canonical_class is None:
            print(f"[local] Melewati subfolder non-kelas: {sub.name}", flush=True)
            continue

        for entry in sub.iterdir():
            if not entry.is_file():
                continue
            if entry.suffix.lower() not in IMAGE_EXTENSIONS:
                continue
            key = (canonical_class, entry.name.lower())
            index[key] = entry
            counts[canonical_class] += 1

    print(
        f"[local] Indeks folder lokal '{local_dir}': "
        + ", ".join(f"{cls}={counts[cls]}" for cls in CLASS_NAMES)
        + f" (total {len(index)} citra)",
        flush=True,
    )
    return index


def _discover_test_images(
    client: httpx.Client,
    root_folder_id: str,
    api_key: str,
) -> list[dict[str, Any]]:
    """Discover all CXR image files across Normal, Pneumonia, and Tuberkulosis subfolders."""
    subfolders = _drive_list_children(
        client,
        root_folder_id,
        api_key,
        extra_query="mimeType = 'application/vnd.google-apps.folder'",
    )

    by_class: dict[str, list[dict[str, Any]]] = {cls: [] for cls in CLASS_NAMES}

    for folder in subfolders:
        canonical_class = _normalize_class_folder(folder.get("name", ""))
        if canonical_class is None:
            print(f"[info] Melewati subfolder non-kelas: {folder.get('name')}", flush=True)
            continue

        files = _drive_list_children(client, folder["id"], api_key)
        image_files = [
            f
            for f in files
            if (
                str(f.get("mimeType", "")).startswith("image/")
                or Path(f.get("name", "")).suffix.lower() in IMAGE_EXTENSIONS
            )
        ]
        image_files.sort(key=lambda item: item.get("name", "").lower())

        for f in image_files:
            by_class[canonical_class].append(
                {
                    "drive_file_id": f["id"],
                    "filename": f["name"],
                    "ground_truth": canonical_class,
                    "drive_size_bytes": int(f["size"]) if f.get("size") else None,
                }
            )

        print(
            f"[drive] Kelas '{canonical_class}' ({folder['name']}): {len(image_files)} citra ditemukan.",
            flush=True,
        )

    # Interleave classes round-robin so small --limit runs (e.g., --limit 9) stay balanced across all 3 classes.
    interleaved: list[dict[str, Any]] = []
    max_len = max((len(v) for v in by_class.values()), default=0)
    for idx in range(max_len):
        for cls in CLASS_NAMES:
            if idx < len(by_class[cls]):
                interleaved.append(by_class[cls][idx])

    return interleaved


def _load_existing_manifest(output_path: Path) -> list[dict[str, Any]]:
    if not output_path.is_file():
        return []
    try:
        with output_path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict) and isinstance(data.get("items"), list):
            return data["items"]
        if isinstance(data, list):
            return data
    except Exception as exc:
        print(
            f"[warn] Gagal membaca manifest lama ({exc}), memulai dari kosong.",
            flush=True,
        )
    return []


def _next_case_number(existing_items: list[dict[str, Any]]) -> int:
    max_num = 0
    for item in existing_items:
        code = str(item.get("case_code") or item.get("id") or "")
        match = CASE_CODE_RE.match(code)
        if match:
            max_num = max(max_num, int(match.group(1)))
    return max(max_num, len(existing_items)) + 1


def _save_manifest_atomic(
    output_path: Path,
    items: list[dict[str, Any]],
    folder_id: str,
    device: str,
) -> None:
    """Persist manifest JSON atomically with class counts and evaluation summary."""
    output_path.parent.mkdir(parents=True, exist_ok=True)

    class_counts = {cls: 0 for cls in CLASS_NAMES}
    for item in items:
        gt = item.get("ground_truth")
        if gt in class_counts:
            class_counts[gt] += 1

    total = len(items)
    unanimous_count = sum(1 for item in items if item.get("is_unanimous"))
    correct_count = sum(
        1
        for item in items
        if item.get("predicted_class") == item.get("ground_truth")
    )
    accuracy_pct = round((correct_count / total) * 100.0, 2) if total > 0 else 0.0

    per_model_correct: Counter[str] = Counter()
    for item in items:
        gt = item.get("ground_truth")
        for m in item.get("models_result", []):
            if m.get("predicted_class") == gt:
                per_model_correct[m["model_key"]] += 1

    per_model_accuracy = {
        key: round((count / total) * 100.0, 2) if total > 0 else 0.0
        for key, count in per_model_correct.items()
    }

    manifest_doc = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source_folder_id": folder_id,
        "device": device,
        "total_items": total,
        "class_counts": class_counts,
        "summary": {
            "unanimous_count": unanimous_count,
            "correct_count": correct_count,
            "accuracy_pct": accuracy_pct,
            "per_model_accuracy_pct": per_model_accuracy,
        },
        "items": items,
    }

    tmp_path = output_path.with_suffix(".json.tmp")
    with tmp_path.open("w", encoding="utf-8") as fh:
        json.dump(manifest_doc, fh, ensure_ascii=False, indent=2)
    os.replace(tmp_path, output_path)


def _strip_base64_from_model_result(model_res: dict[str, Any]) -> dict[str, Any]:
    return {
        k: v
        for k, v in model_res.items()
        if not k.endswith("_base64")
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Mendata citra test Kaggle di Google Drive publik, menjalankan inferensi "
            "komparasi 3 model (tanpa menyimpan base64), dan menyimpan manifest JSON."
        )
    )
    parser.add_argument(
        "--local-dir",
        type=Path,
        default=None,
        help=(
            "Path folder lokal yang berisi subfolder Normal, Pneumonia, dan "
            "Tuberkulosis/Tuberculosis. Jika diisi, file dibaca langsung dari disk "
            "tanpa mengunduh citra dari Google Drive (tetap menggunakan drive_file_id "
            "asli dari Google Drive API v3)."
        ),
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Batasi jumlah total citra yang diproses (opsional, misal 9 untuk uji coba seimbang 3 kelas).",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT_PATH,
        help=f"Lokasi berkas output manifest JSON (default: {DEFAULT_OUTPUT_PATH}).",
    )
    parser.add_argument(
        "--save-every",
        type=int,
        default=5,
        help="Simpan progres ke disk setiap N berkas baru agar aman saat dihentikan (default: 5).",
    )
    parser.add_argument(
        "--delay",
        type=float,
        default=DEFAULT_DOWNLOAD_DELAY_SECONDS,
        help=(
            "Jeda (detik) antar unduhan saat mode fallback download dari Google Drive "
            f"(default: {DEFAULT_DOWNLOAD_DELAY_SECONDS}). Diabaikan bila --local-dir dipakai."
        ),
    )
    args = parser.parse_args()

    load_dotenv(DEFAULT_ENV_PATH)
    api_key = os.getenv("GOOGLE_DRIVE_API_KEY", "").strip()
    folder_id = os.getenv("KAGGLE_TEST_FOLDER_ID", "").strip()

    if not api_key or not folder_id:
        print(
            "[error] GOOGLE_DRIVE_API_KEY dan KAGGLE_TEST_FOLDER_ID harus diisi di backend/.env.",
            file=sys.stderr,
        )
        return 1

    local_index: dict[tuple[str, str], Path] | None = None
    if args.local_dir is not None:
        try:
            local_index = _index_local_images(args.local_dir.expanduser().resolve())
        except FileNotFoundError as exc:
            print(f"[error] {exc}", file=sys.stderr)
            return 1

    print("[1/3] Mendata struktur folder & metadata berkas dari Google Drive API v3...", flush=True)
    client_headers = {"User-Agent": DEFAULT_USER_AGENT}
    with httpx.Client(follow_redirects=True, headers=client_headers) as client:
        all_files = _discover_test_images(client, folder_id, api_key)

        if not all_files:
            print(
                "[error] Tidak ditemukan citra pada subfolder Normal/Pneumonia/Tuberkulosis.",
                file=sys.stderr,
            )
            return 1

        target_files = all_files[: args.limit] if args.limit and args.limit > 0 else all_files
        source_mode_label = (
            f"LOKAL ({args.local_dir})"
            if local_index is not None
            else f"GOOGLE DRIVE (jeda {args.delay:.1f}s/unduhan)"
        )
        print(
            f"[info] Total citra di Google Drive: {len(all_files)} | "
            f"Target proses kali ini: {len(target_files)} | Sumber gambar: {source_mode_label}",
            flush=True,
        )

        existing_items = _load_existing_manifest(args.output)
        existing_ids = {item["drive_file_id"] for item in existing_items if "drive_file_id" in item}
        pending_files = [f for f in target_files if f["drive_file_id"] not in existing_ids]

        skipped_count = len(target_files) - len(pending_files)
        if skipped_count > 0:
            print(
                f"[resume] {skipped_count} berkas sudah ada di manifest dan akan dilewati.",
                flush=True,
            )

        if not pending_files:
            print(
                "[done] Seluruh berkas target sudah tersimpan di manifest. Tidak ada proses baru.",
                flush=True,
            )
            _save_manifest_atomic(args.output, existing_items, folder_id, device="cpu")
            return 0

        print("[2/3] Memuat 3 arsitektur PyTorch (VGG-16, ResNet-50, MobileNetV2)...", flush=True)
        service = CXRModelService()
        service.load_all_models()
        if len(service.models) != 3:
            print(f"[error] Model gagal dimuat lengkap: {service.load_errors}", file=sys.stderr)
            return 1
        print(f"[info] 3/3 model siap pada device: {service.device}", flush=True)

        print(f"[3/3] Memulai inferensi komparasi untuk {len(pending_files)} citra baru...", flush=True)
        items = list(existing_items)
        next_case_num = _next_case_number(items)
        processed_new = 0
        failed_count = 0
        t_batch_start = time.perf_counter()

        for idx, file_meta in enumerate(pending_files, start=1):
            drive_file_id = file_meta["drive_file_id"]
            filename = file_meta["filename"]
            ground_truth = file_meta["ground_truth"]
            drive_size_bytes = file_meta.get("drive_size_bytes")

            try:
                if local_index is not None:
                    local_path = local_index.get((ground_truth, filename.lower()))
                    if local_path is None:
                        raise FileNotFoundError(
                            f"Berkas lokal tidak ditemukan untuk kelas '{ground_truth}' dan nama '{filename}'."
                        )
                    raw_bytes = local_path.read_bytes()
                    file_size_bytes = (
                        int(drive_size_bytes) if drive_size_bytes is not None else len(raw_bytes)
                    )
                else:
                    if idx > 1 and args.delay > 0:
                        time.sleep(args.delay)
                    raw_bytes = _download_drive_file(client, drive_file_id, api_key)
                    file_size_bytes = (
                        int(drive_size_bytes) if drive_size_bytes is not None else len(raw_bytes)
                    )

                pil_image = Image.open(io.BytesIO(raw_bytes))
                pil_image.load()
                orig_w, orig_h = pil_image.size

                input_tensor, resized_rgb, original_b64 = service.preprocess_image(pil_image)
                results, consensus = service.predict_compare(
                    input_tensor, resized_rgb, original_b64
                )

                lightweight_models = [
                    _strip_base64_from_model_result(r) for r in results
                ]

                agreed_class = consensus["agreed_class"]
                if agreed_class is not None:
                    predicted_class = agreed_class
                    agreeing_confs = [
                        r["confidence"]
                        for r in lightweight_models
                        if r["predicted_class"] == agreed_class
                    ]
                    top_confidence = round(
                        sum(agreeing_confs) / len(agreeing_confs), 2
                    )
                else:
                    highest = consensus["highest_confidence_model"]
                    predicted_class = highest["predicted_class"]
                    top_confidence = highest["confidence"]

                case_code = f"TEST-{next_case_num:04d}"
                next_case_num += 1

                entry: dict[str, Any] = {
                    "id": case_code,
                    "drive_file_id": drive_file_id,
                    "case_code": case_code,
                    "filename": filename,
                    "ground_truth": ground_truth,
                    "predicted_class": predicted_class,
                    "is_correct": predicted_class == ground_truth,
                    "confidence": top_confidence,
                    "is_unanimous": consensus["is_unanimous"],
                    "consensus_status": consensus["status"],
                    "consensus_summary": consensus["summary"],
                    "fastest_model": consensus["fastest_model"]["model_name"],
                    "fastest_latency_ms": consensus["fastest_model"]["latency_ms"],
                    "models_result": lightweight_models,
                    "layman_summary": consensus["layman_summary"],
                    "file_size_bytes": file_size_bytes,
                    "original_dimensions": {"width": orig_w, "height": orig_h},
                }

                items.append(entry)
                processed_new += 1

                match_tag = "COCOK" if entry["is_correct"] else "BEDA"
                print(
                    f"  [{idx:03d}/{len(pending_files):03d}] {case_code} | {filename} | "
                    f"GT={ground_truth} -> Pred={predicted_class} ({top_confidence:.2f}%) "
                    f"[{match_tag} | {consensus['agreement_count']}/{consensus['total_models']}] | "
                    f"Tercepat: {entry['fastest_model']} ({entry['fastest_latency_ms']:.1f} ms)",
                    flush=True,
                )

                if processed_new % max(1, args.save_every) == 0:
                    _save_manifest_atomic(
                        args.output, items, folder_id, device=str(service.device)
                    )
            except Exception as exc:
                failed_count += 1
                print(
                    f"  [ERROR] [{idx:03d}/{len(pending_files):03d}] {filename} ({drive_file_id}): {exc}",
                    file=sys.stderr,
                    flush=True,
                )

        _save_manifest_atomic(args.output, items, folder_id, device=str(service.device))
        elapsed = time.perf_counter() - t_batch_start
        print(
            f"\n[selesai] {processed_new} citra baru diproses, {skipped_count} dilewati, "
            f"{failed_count} gagal dalam {elapsed:.1f} detik.",
            flush=True,
        )
        print(f"[output] Manifest tersimpan di: {args.output} (total {len(items)} item)", flush=True)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
