import type {
  AnalysisMode,
  DefaultDatasetResponse,
  HealthResponse,
  ModelKey,
  PredictResponse,
} from './types';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string') {
      return data.detail;
    }
  } catch {
    // Fallback to HTTP status
  }
  return `Permintaan gagal (HTTP ${response.status}).`;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/api/health`, {
    method: 'GET',
    signal,
  });

  if (!response.ok) {
    throw new ApiError(await parseErrorMessage(response), response.status);
  }

  return (await response.json()) as HealthResponse;
}

export async function runPrediction(
  file: File,
  mode: AnalysisMode,
  modelName: ModelKey
): Promise<PredictResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('mode', mode);
  formData.append('model_name', modelName);

  const response = await fetch(`${API_BASE_URL}/api/predict`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new ApiError(await parseErrorMessage(response), response.status);
  }

  return (await response.json()) as PredictResponse;
}

export async function fetchDefaultDataset(signal?: AbortSignal): Promise<DefaultDatasetResponse> {
  const response = await fetch(`${API_BASE_URL}/api/default-dataset`, {
    method: 'GET',
    signal,
  });

  if (!response.ok) {
    throw new ApiError(await parseErrorMessage(response), response.status);
  }

  return (await response.json()) as DefaultDatasetResponse;
}

export function getDriveProxyImageUrl(fileId: string): string {
  return `${API_BASE_URL}/api/drive-image/${encodeURIComponent(fileId)}`;
}

export function getDriveProxyThumbnailUrl(fileId: string): string {
  return `${API_BASE_URL}/api/drive-image/${encodeURIComponent(fileId)}?thumb=1`;
}

export async function fetchDriveProxyImageAsFile(
  fileId: string,
  filename: string,
  timeoutMs = 20_000,
  accessToken?: string | null
): Promise<File> {
  const controller = new AbortController();
  const timerId = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {};
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const response = await fetch(getDriveProxyImageUrl(fileId), {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new ApiError(await parseErrorMessage(response), response.status);
    }

    const blob = await response.blob();
    if (blob.size === 0) {
      throw new ApiError('Berkas citra yang diunduh kosong.', 502);
    }
    const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/png';
    return new File([blob], filename, { type: mime });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        'Waktu unduh citra asli melebihi batas 20 detik. Periksa koneksi jaringan lalu coba ulang.',
        408
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timerId);
  }
}

export async function analyzeDriveFile(
  fileId: string,
  mode: AnalysisMode,
  modelName: ModelKey,
  filename?: string,
  accessToken?: string | null
): Promise<PredictResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetch(`${API_BASE_URL}/api/analyze-drive-file`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      file_id: fileId,
      mode,
      model_name: modelName,
      filename,
    }),
  });

  if (!response.ok) {
    throw new ApiError(await parseErrorMessage(response), response.status);
  }

  return (await response.json()) as PredictResponse;
}
