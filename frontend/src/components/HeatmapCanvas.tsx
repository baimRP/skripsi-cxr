import { useEffect, useRef } from 'react';

interface DecodedHeatmap {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  activations: Float32Array;
}

const decodedCache = new Map<string, DecodedHeatmap>();

/**
 * Recover normalized Grad-CAM activation scalar [0, 1] from an OpenCV COLORMAP_JET RGB pixel.
 */
function jetRgbToActivation(r: number, g: number, b: number): number {
  if (r <= 10 && g <= 10) {
    // Dark blue (0,0,128) -> Blue (0,0,255): [0.000, 0.125]
    return Math.max(0, Math.min(0.125, ((b - 128) / 127) * 0.125));
  }
  if (r <= 10 && b >= g) {
    // Blue (0,0,255) -> Cyan (0,255,255): [0.125, 0.375]
    return 0.125 + (g / 255) * 0.25;
  }
  if (g >= r && g >= b) {
    // Cyan (0,255,255) -> Green -> Yellow (255,255,0): [0.375, 0.625]
    return 0.375 + ((r + (255 - b)) / 510) * 0.25;
  }
  if (b <= 10 && g > 10) {
    // Yellow (255,255,0) -> Orange -> Red (255,0,0): [0.625, 0.875]
    return 0.625 + ((255 - g) / 255) * 0.25;
  }
  // Red (255,0,0) -> Dark Red (128,0,0): [0.875, 1.000]
  return 0.875 + Math.max(0, Math.min(0.125, ((255 - r) / 127) * 0.125));
}

function decodeHeatmapDataUrl(dataUrl: string): Promise<DecodedHeatmap> {
  const cached = decodedCache.get(dataUrl);
  if (cached) {
    return Promise.resolve(cached);
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 224;
      const height = img.naturalHeight || 224;
      const offscreen = document.createElement('canvas');
      offscreen.width = width;
      offscreen.height = height;
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const rgba = imageData.data;
      const pixelCount = width * height;
      const activations = new Float32Array(pixelCount);

      for (let i = 0; i < pixelCount; i++) {
        const offset = i * 4;
        activations[i] = jetRgbToActivation(rgba[offset], rgba[offset + 1], rgba[offset + 2]);
      }

      const decoded: DecodedHeatmap = { width, height, rgba, activations };
      if (decodedCache.size > 24) {
        const oldestKey = decodedCache.keys().next().value;
        if (oldestKey) decodedCache.delete(oldestKey);
      }
      decodedCache.set(dataUrl, decoded);
      resolve(decoded);
    };
    img.onerror = () => reject(new Error('Failed to load heatmap image'));
    img.src = dataUrl;
  });
}

interface HeatmapCanvasProps {
  heatmapBase64: string;
  opacity: number;
  thresholdPct: number;
  clipPath?: string;
  alt: string;
}

/**
 * Renders the Grad-CAM JET heatmap on a client-side canvas, allowing smooth
 * alpha thresholding to hide low-activation blue background pixels so lung
 * parenchyma remains clearly visible underneath yellow-red focal hotspots.
 */
export function HeatmapCanvas({
  heatmapBase64,
  opacity,
  thresholdPct,
  clipPath,
  alt,
}: HeatmapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    void decodeHeatmapDataUrl(heatmapBase64)
      .then((decoded) => {
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;

        if (canvas.width !== decoded.width || canvas.height !== decoded.height) {
          canvas.width = decoded.width;
          canvas.height = decoded.height;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const out = ctx.createImageData(decoded.width, decoded.height);
        const dst = out.data;
        const src = decoded.rgba;
        const acts = decoded.activations;
        const pixelCount = decoded.width * decoded.height;

        if (thresholdPct <= 0) {
          dst.set(src);
        } else {
          const threshold = thresholdPct / 100;
          const feather = 0.08;
          const lowEdge = Math.max(0, threshold - feather);
          const highEdge = Math.min(1, threshold + feather);
          const span = Math.max(0.001, highEdge - lowEdge);

          for (let i = 0; i < pixelCount; i++) {
            const offset = i * 4;
            const act = acts[i];
            dst[offset] = src[offset];
            dst[offset + 1] = src[offset + 1];
            dst[offset + 2] = src[offset + 2];

            if (act <= lowEdge) {
              dst[offset + 3] = 0;
            } else if (act >= highEdge) {
              dst[offset + 3] = 255;
            } else {
              dst[offset + 3] = Math.round(((act - lowEdge) / span) * 255);
            }
          }
        }

        ctx.putImageData(out, 0, 0);
      })
      .catch(() => {
        // Ignore decode errors cleanly
      });

    return () => {
      cancelled = true;
    };
  }, [heatmapBase64, thresholdPct]);

  return (
    <canvas
      ref={canvasRef}
      width={224}
      height={224}
      role="img"
      aria-label={alt}
      className="pointer-events-none absolute inset-0 block h-full w-full object-contain"
      style={{
        opacity: opacity / 100,
        clipPath,
      }}
    />
  );
}
