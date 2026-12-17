import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Contrast,
  Flame,
  LayoutGrid,
  Maximize2,
  RotateCcw,
  SlidersHorizontal,
  SunMedium,
} from 'lucide-react';
import {
  CLASS_STYLE_MAP,
  formatDecimalId,
  type CXRClass,
  type ModelKey,
  type ModelPrediction,
} from '../types';
import type { LightboxItem } from './GradCAMLightbox';
import { HeatmapCanvas } from './HeatmapCanvas';

export interface ViewerDisplaySettings {
  opacity: number;
  brightness: number;
  contrast: number;
  inverted: boolean;
  thresholdPct: number;
}

export const DEFAULT_VIEWER_SETTINGS: ViewerDisplaySettings = {
  opacity: 45,
  brightness: 100,
  contrast: 100,
  inverted: false,
  thresholdPct: 0,
};

export interface ViewportTransform {
  scale: number;
  /** Horizontal translation in percentage of container width */
  tx: number;
  /** Vertical translation in percentage of container height */
  ty: number;
}

export const DEFAULT_VIEWPORT: ViewportTransform = {
  scale: 1,
  tx: 0,
  ty: 0,
};

export const MIN_VIEWPORT_SCALE = 1;
export const MAX_VIEWPORT_SCALE = 5;

export function clampViewport(next: ViewportTransform): ViewportTransform {
  const scale = Math.min(MAX_VIEWPORT_SCALE, Math.max(MIN_VIEWPORT_SCALE, next.scale));
  if (scale <= 1.001) {
    return DEFAULT_VIEWPORT;
  }
  const maxPan = ((scale - 1) / 2) * 100;
  return {
    scale,
    tx: Math.min(maxPan, Math.max(-maxPan, next.tx)),
    ty: Math.min(maxPan, Math.max(-maxPan, next.ty)),
  };
}

/**
 * Cursor-targeted zoom: keeps the exact image pixel under `(clientX, clientY)`
 * pinned in place while zooming smoothly between 1× and 5×.
 */
export function zoomViewportAtClientPoint(
  prev: ViewportTransform,
  targetScale: number,
  clientX: number,
  clientY: number,
  rect: DOMRect
): ViewportTransform {
  if (rect.width <= 0 || rect.height <= 0) return prev;
  const clampedScale = Math.min(MAX_VIEWPORT_SCALE, Math.max(MIN_VIEWPORT_SCALE, targetScale));
  if (clampedScale <= 1.001) {
    return DEFAULT_VIEWPORT;
  }

  // Normalized cursor offset relative to container center in [-50, +50] (%)
  const px = ((clientX - rect.left) / rect.width - 0.5) * 100;
  const py = ((clientY - rect.top) / rect.height - 0.5) * 100;

  const ratio = clampedScale / prev.scale;
  const nextTx = px - ratio * (px - prev.tx);
  const nextTy = py - ratio * (py - prev.ty);

  return clampViewport({ scale: clampedScale, tx: nextTx, ty: nextTy });
}

export function panViewportByPixels(
  prev: ViewportTransform,
  deltaX: number,
  deltaY: number,
  rect: DOMRect
): ViewportTransform {
  if (prev.scale <= 1.001 || rect.width <= 0 || rect.height <= 0) return prev;
  const dtx = (deltaX / rect.width) * 100;
  const dty = (deltaY / rect.height) * 100;
  return clampViewport({
    scale: prev.scale,
    tx: prev.tx + dtx,
    ty: prev.ty + dty,
  });
}

export function formatFlexibleZoom(scale: number): string {
  if (scale <= 1.01) return '1×';
  return `${formatDecimalId(scale, 2).replace(/,00$/, '')}×`;
}

type ViewerLayoutMode = 'split' | 'side-by-side';
type CompareFocusKey = 'all' | ModelKey;

const COMPARE_PILL_ORDER: ModelKey[] = ['mobilenetv2', 'resnet50', 'vgg16'];

export function buildRadiographFilter(settings: ViewerDisplaySettings): string {
  return `brightness(${settings.brightness}%) contrast(${settings.contrast}%)${
    settings.inverted ? ' invert(1)' : ''
  }`;
}

function SmallClassPill({ cxrClass }: { cxrClass: CXRClass }) {
  const style = CLASS_STYLE_MAP[cxrClass];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-semibold ${style.bg} ${style.text} ${style.border}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dotColor}`} />
      <span>{cxrClass}</span>
    </span>
  );
}

/**
 * Interactive Split-Screen Curtain stage with flexible cursor-targeted wheel/pinch/double-click zoom
 * and drag-to-pan (while dragging the center handle always moves the split hairline cleanly).
 */
function SplitCurtainStage({
  model,
  settings,
  viewport,
  onChangeViewport,
  onResetViewport,
  onZoomLightbox,
}: {
  model: ModelPrediction;
  settings: ViewerDisplaySettings;
  viewport: ViewportTransform;
  onChangeViewport: (updater: (prev: ViewportTransform) => ViewportTransform) => void;
  onResetViewport: () => void;
  onZoomLightbox: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [splitPos, setSplitPos] = useState<number>(50);
  const [dragMode, setDragMode] = useState<'none' | 'split' | 'pan'>('none');
  const [isHoveringSplit, setIsHoveringSplit] = useState<boolean>(false);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const didPanDragRef = useRef<boolean>(false);
  const pinchStateRef = useRef<{ dist: number; scale: number } | null>(null);
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  const cxrFilter = buildRadiographFilter(settings);
  const isZoomed = viewport.scale > 1.01;
  const transformCss = `translate(${viewport.tx}%, ${viewport.ty}%) scale(${viewport.scale})`;

  // Non-passive wheel listener for smooth cursor-targeted zoom directly on the radiograph
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = event.deltaY < 0 ? 1.16 : 1 / 1.16;
      onChangeViewport((prev) =>
        zoomViewportAtClientPoint(prev, prev.scale * factor, event.clientX, event.clientY, rect)
      );
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        const dx = event.touches[0].clientX - event.touches[1].clientX;
        const dy = event.touches[0].clientY - event.touches[1].clientY;
        pinchStateRef.current = {
          dist: Math.hypot(dx, dy) || 1,
          scale: viewportRef.current.scale,
        };
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length === 2 && pinchStateRef.current) {
        event.preventDefault();
        const dx = event.touches[0].clientX - event.touches[1].clientX;
        const dy = event.touches[0].clientY - event.touches[1].clientY;
        const currentDist = Math.hypot(dx, dy);
        const midX = (event.touches[0].clientX + event.touches[1].clientX) / 2;
        const midY = (event.touches[0].clientY + event.touches[1].clientY) / 2;
        const nextScale = pinchStateRef.current.scale * (currentDist / pinchStateRef.current.dist);
        const rect = el.getBoundingClientRect();
        onChangeViewport((prev) => zoomViewportAtClientPoint(prev, nextScale, midX, midY, rect));
      }
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) {
        pinchStateRef.current = null;
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
    };
  }, [onChangeViewport]);

  const updateSplitFromClientX = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const rawPct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPos(Math.min(98, Math.max(2, rawPct)));
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button[data-no-drag="true"]')) {
      return;
    }
    if (pinchStateRef.current) return;

    const hitSplitHandle = Boolean(
      (event.target as HTMLElement).closest('[data-split-handle="true"]')
    );

    event.currentTarget.setPointerCapture(event.pointerId);
    pointerDownPosRef.current = { x: event.clientX, y: event.clientY };
    didPanDragRef.current = false;

    if (hitSplitHandle) {
      setDragMode('split');
      updateSplitFromClientX(event.clientX);
    } else if (isZoomed) {
      setDragMode('pan');
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragMode === 'none') return;
    if (dragMode === 'split') {
      updateSplitFromClientX(event.clientX);
    } else if (dragMode === 'pan' && lastPointerRef.current && containerRef.current) {
      const dx = event.clientX - lastPointerRef.current.x;
      const dy = event.clientY - lastPointerRef.current.y;
      if (
        pointerDownPosRef.current &&
        Math.hypot(
          event.clientX - pointerDownPosRef.current.x,
          event.clientY - pointerDownPosRef.current.y
        ) > 4
      ) {
        didPanDragRef.current = true;
      }
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
      const rect = containerRef.current.getBoundingClientRect();
      onChangeViewport((prev) => panViewportByPixels(prev, dx, dy, rect));
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const wasSplit = dragMode === 'split';
    const wasPanDrag = didPanDragRef.current;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    // Clean single click on the radiograph at 1× zooms right into the clicked area
    if (
      !wasSplit &&
      !wasPanDrag &&
      !isZoomed &&
      pointerDownPosRef.current &&
      !(event.target as HTMLElement).closest('button[data-no-drag="true"]') &&
      !(event.target as HTMLElement).closest('[data-split-handle="true"]') &&
      containerRef.current
    ) {
      const moved = Math.hypot(
        event.clientX - pointerDownPosRef.current.x,
        event.clientY - pointerDownPosRef.current.y
      );
      if (moved <= 4) {
        const rect = containerRef.current.getBoundingClientRect();
        onChangeViewport((prev) =>
          zoomViewportAtClientPoint(prev, 2.25, event.clientX, event.clientY, rect)
        );
      }
    }

    setDragMode('none');
    lastPointerRef.current = null;
    pointerDownPosRef.current = null;
    didPanDragRef.current = false;
  };

  const handleDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (
      (event.target as HTMLElement).closest('button[data-no-drag="true"]') ||
      (event.target as HTMLElement).closest('[data-split-handle="true"]')
    ) {
      return;
    }
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    onChangeViewport((prev) =>
      prev.scale > 1.05
        ? DEFAULT_VIEWPORT
        : zoomViewportAtClientPoint(prev, 2.5, event.clientX, event.clientY, rect)
    );
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSplitPos((prev) => Math.max(2, prev - 5));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSplitPos((prev) => Math.min(98, prev + 5));
    }
  };

  return (
    <div className="mx-auto w-full max-w-[460px]">
      <div
        ref={containerRef}
        role="slider"
        tabIndex={0}
        aria-label={`Tirai perbandingan CXR asli dan Grad-CAM ${model.model_name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(splitPos)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
        className={`relative aspect-square w-full touch-none select-none overflow-hidden rounded-lg border border-slate-800 bg-[#0B1120] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
          dragMode === 'split' || isHoveringSplit
            ? 'cursor-ew-resize'
            : dragMode === 'pan'
              ? 'cursor-grabbing'
              : isZoomed
                ? 'cursor-grab'
                : 'cursor-zoom-in'
        }`}
      >
        {/* Base Radiograph Layer (Flexible Cursor-Targeted Zoom + Pan) */}
        <div
          className={`relative h-full w-full ${
            dragMode === 'pan' ? '' : 'transition-transform duration-100 ease-out'
          }`}
          style={{ transform: transformCss, transformOrigin: 'center center' }}
        >
          <img
            src={model.original_image_base64}
            alt={`Citra CXR asli ${model.model_name}`}
            draggable={false}
            className="pointer-events-none block h-full w-full object-contain"
            style={{ filter: cxrFilter }}
          />
        </div>

        {/* Viewport-Clipped Right Side: Grad-CAM Heatmap stays 100% aligned with hairline at any zoom/pan */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ clipPath: `inset(0 0 0 ${splitPos}%)` }}
        >
          <div
            className={`relative h-full w-full ${
              dragMode === 'pan' ? '' : 'transition-transform duration-100 ease-out'
            }`}
            style={{ transform: transformCss, transformOrigin: 'center center' }}
          >
            <HeatmapCanvas
              heatmapBase64={model.gradcam_heatmap_base64}
              opacity={settings.opacity}
              thresholdPct={settings.thresholdPct}
              alt={`Overlay Grad-CAM ${model.model_name}`}
            />
          </div>
        </div>

        {/* Vertical Split Hairline & Tactile Handle (dedicated ew-resize zone) */}
        <div
          data-split-handle="true"
          onPointerEnter={() => setIsHoveringSplit(true)}
          onPointerLeave={() => setIsHoveringSplit(false)}
          className="absolute inset-y-0 z-20 w-7 -translate-x-1/2 cursor-ew-resize"
          style={{ left: `${splitPos}%` }}
          title="Seret kiri–kanan untuk menggeser tirai perbandingan"
        >
          <div
            className={`pointer-events-none mx-auto h-full transition-colors ${
              dragMode === 'split' || isHoveringSplit ? 'w-0.5 bg-[#38BDF8]' : 'w-px bg-white/85'
            }`}
          />
          <div
            className={`pointer-events-none absolute top-1/2 left-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border bg-[#0F172A]/95 text-white shadow-md transition-all duration-150 ${
              dragMode === 'split'
                ? 'scale-110 border-[#38BDF8] ring-2 ring-[#38BDF8]/40'
                : isHoveringSplit
                  ? 'scale-105 border-[#38BDF8] ring-2 ring-[#38BDF8]/25'
                  : 'border-white/80'
            }`}
          >
            <ChevronLeft className="-mr-0.5 h-3.5 w-3.5" strokeWidth={2} />
            <ChevronRight className="-ml-0.5 h-3.5 w-3.5" strokeWidth={2} />
          </div>
        </div>

        {/* Radiology HUD — Top Left */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 space-y-0.5 rounded bg-[#0B1120]/75 px-2 py-1 font-mono text-[10px] leading-tight text-slate-200/90">
          <div className="font-semibold text-white">
            {model.model_name.toUpperCase()} · {model.predicted_class.toUpperCase()}
          </div>
          <div className="text-slate-300/80">
            {model.target_layer}
            {settings.inverted ? ' · INVERT' : ''}
          </div>
        </div>

        {/* Radiology HUD — Top Right + Reset Zoom + Lightbox Expand */}
        <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
          {isZoomed && (
            <button
              type="button"
              data-no-drag="true"
              onClick={onResetViewport}
              className="no-print inline-flex h-7 items-center gap-1 rounded border border-[#38BDF8]/50 bg-[#0F172A]/90 px-2 font-mono tabular-nums text-[10px] font-medium text-[#38BDF8] transition-colors hover:bg-slate-800 hover:text-white"
              title="Kembalikan perbesaran ke 1×"
            >
              <span>{formatFlexibleZoom(viewport.scale)}</span>
              <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
            </button>
          )}
          {!isZoomed && (
            <div className="pointer-events-none rounded bg-[#0B1120]/75 px-2 py-1 font-mono tabular-nums text-[10px] text-slate-200/90">
              224×224
            </div>
          )}
          <button
            type="button"
            data-no-drag="true"
            onClick={onZoomLightbox}
            className="no-print inline-flex h-7 w-7 items-center justify-center rounded border border-slate-700/90 bg-[#0F172A]/90 text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-white"
            title="Perbesar di Lightbox"
            aria-label={`Perbesar citra ${model.model_name}`}
          >
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Radiology HUD — Bottom Left / Right */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-20 rounded bg-[#0B1120]/75 px-2 py-0.5 font-mono text-[10px] tracking-wide text-slate-200/90">
          CXR ASLI
        </div>
        <div className="pointer-events-none absolute right-2.5 bottom-2.5 z-20 rounded bg-[#0B1120]/75 px-2 py-0.5 font-mono tabular-nums text-[10px] tracking-wide text-slate-200/90">
          GRAD-CAM · {settings.opacity}%
          {settings.thresholdPct > 0 ? ` · ≥${settings.thresholdPct}%` : ''}
        </div>
      </div>

      <p className="no-print mt-2 text-center font-mono text-[10px] leading-relaxed text-slate-400">
        Klik atau scroll pada area foto untuk zoom di titik pilihan · Seret foto untuk menggeser
        saat diperbesar · Arahkan ke garis tengah untuk menggeser tirai
      </p>
    </div>
  );
}

/**
 * Synchronized zoomable/pannable radiograph tile used in Side-by-Side and 3-Model Compare grids.
 * Zooming or panning on ANY tile moves all tiles together for exact anatomical comparison.
 */
function SideBySideTile({
  originalBase64,
  heatmapBase64,
  settings,
  viewport,
  onChangeViewport,
  onResetViewport,
  hudTopLeft,
  hudSubLeft,
  badge,
  onZoomLightbox,
}: {
  originalBase64: string;
  heatmapBase64?: string;
  settings: ViewerDisplaySettings;
  viewport: ViewportTransform;
  onChangeViewport: (updater: (prev: ViewportTransform) => ViewportTransform) => void;
  onResetViewport: () => void;
  hudTopLeft: string;
  hudSubLeft: string;
  badge?: React.ReactNode;
  onZoomLightbox: () => void;
}) {
  const tileRef = useRef<HTMLDivElement | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const didPanDragRef = useRef<boolean>(false);
  const pinchStateRef = useRef<{ dist: number; scale: number } | null>(null);
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  const cxrFilter = buildRadiographFilter(settings);
  const isZoomed = viewport.scale > 1.01;
  const transformCss = `translate(${viewport.tx}%, ${viewport.ty}%) scale(${viewport.scale})`;

  useEffect(() => {
    const el = tileRef.current;
    if (!el) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = event.deltaY < 0 ? 1.16 : 1 / 1.16;
      onChangeViewport((prev) =>
        zoomViewportAtClientPoint(prev, prev.scale * factor, event.clientX, event.clientY, rect)
      );
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        const dx = event.touches[0].clientX - event.touches[1].clientX;
        const dy = event.touches[0].clientY - event.touches[1].clientY;
        pinchStateRef.current = {
          dist: Math.hypot(dx, dy) || 1,
          scale: viewportRef.current.scale,
        };
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length === 2 && pinchStateRef.current) {
        event.preventDefault();
        const dx = event.touches[0].clientX - event.touches[1].clientX;
        const dy = event.touches[0].clientY - event.touches[1].clientY;
        const currentDist = Math.hypot(dx, dy);
        const midX = (event.touches[0].clientX + event.touches[1].clientX) / 2;
        const midY = (event.touches[0].clientY + event.touches[1].clientY) / 2;
        const nextScale = pinchStateRef.current.scale * (currentDist / pinchStateRef.current.dist);
        const rect = el.getBoundingClientRect();
        onChangeViewport((prev) => zoomViewportAtClientPoint(prev, nextScale, midX, midY, rect));
      }
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) {
        pinchStateRef.current = null;
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
    };
  }, [onChangeViewport]);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button[data-no-pan="true"]')) {
      return;
    }
    if (pinchStateRef.current) return;
    pointerDownPosRef.current = { x: event.clientX, y: event.clientY };
    didPanDragRef.current = false;
    if (!isZoomed) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsPanning(true);
    lastPointerRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanning || !lastPointerRef.current || !tileRef.current) return;
    const dx = event.clientX - lastPointerRef.current.x;
    const dy = event.clientY - lastPointerRef.current.y;
    if (
      pointerDownPosRef.current &&
      Math.hypot(
        event.clientX - pointerDownPosRef.current.x,
        event.clientY - pointerDownPosRef.current.y
      ) > 4
    ) {
      didPanDragRef.current = true;
    }
    lastPointerRef.current = { x: event.clientX, y: event.clientY };
    const rect = tileRef.current.getBoundingClientRect();
    onChangeViewport((prev) => panViewportByPixels(prev, dx, dy, rect));
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const wasPanDrag = didPanDragRef.current;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (
      !wasPanDrag &&
      !isZoomed &&
      pointerDownPosRef.current &&
      !(event.target as HTMLElement).closest('button[data-no-pan="true"]') &&
      tileRef.current
    ) {
      const moved = Math.hypot(
        event.clientX - pointerDownPosRef.current.x,
        event.clientY - pointerDownPosRef.current.y
      );
      if (moved <= 4) {
        const rect = tileRef.current.getBoundingClientRect();
        onChangeViewport((prev) =>
          zoomViewportAtClientPoint(prev, 2.25, event.clientX, event.clientY, rect)
        );
      }
    }

    setIsPanning(false);
    lastPointerRef.current = null;
    pointerDownPosRef.current = null;
    didPanDragRef.current = false;
  };

  const handleDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button[data-no-pan="true"]')) {
      return;
    }
    const rect = tileRef.current?.getBoundingClientRect();
    if (!rect) return;
    onChangeViewport((prev) =>
      prev.scale > 1.05
        ? DEFAULT_VIEWPORT
        : zoomViewportAtClientPoint(prev, 2.5, event.clientX, event.clientY, rect)
    );
  };

  return (
    <div className="group relative overflow-hidden rounded-lg border border-slate-800 bg-[#0B1120] transition-colors duration-200 hover:border-slate-600">
      <div
        ref={tileRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        className={`relative block aspect-square w-full touch-none select-none overflow-hidden bg-[#0B1120] ${
          isPanning ? 'cursor-grabbing' : isZoomed ? 'cursor-grab' : 'cursor-zoom-in'
        }`}
        title="Scroll atau klik ganda untuk zoom pada bagian yang diinginkan · Seret untuk menggeser"
      >
        <div
          className={`relative h-full w-full ${
            isPanning ? '' : 'transition-transform duration-100 ease-out'
          }`}
          style={{ transform: transformCss, transformOrigin: 'center center' }}
        >
          <img
            src={originalBase64}
            alt={hudTopLeft}
            draggable={false}
            className="pointer-events-none block h-full w-full object-contain"
            style={{ filter: cxrFilter }}
          />
          {heatmapBase64 && (
            <HeatmapCanvas
              heatmapBase64={heatmapBase64}
              opacity={settings.opacity}
              thresholdPct={settings.thresholdPct}
              alt={`Overlay Grad-CAM ${hudTopLeft}`}
            />
          )}
        </div>

        {/* HUD Top Left */}
        <div className="pointer-events-none absolute top-2 left-2 z-10 max-w-[68%] rounded bg-[#0B1120]/75 px-2 py-1 text-left font-mono text-[10px] leading-tight text-slate-200/90">
          <div className="truncate font-semibold text-white">{hudTopLeft}</div>
          <div className="truncate text-slate-300/80">{hudSubLeft}</div>
        </div>

        {/* HUD Top Right */}
        <div className="absolute top-2 right-2 z-10 flex flex-col items-end gap-1">
          <div className="pointer-events-none">{badge}</div>
          {isZoomed ? (
            <button
              type="button"
              data-no-pan="true"
              onClick={onResetViewport}
              className="no-print inline-flex items-center gap-1 rounded border border-[#38BDF8]/50 bg-[#0F172A]/90 px-1.5 py-0.5 font-mono tabular-nums text-[10px] font-medium text-[#38BDF8] transition-colors hover:bg-slate-800 hover:text-white"
              title="Reset zoom ke 1×"
            >
              <span>{formatFlexibleZoom(viewport.scale)}</span>
              <RotateCcw className="h-2.5 w-2.5" strokeWidth={1.75} />
            </button>
          ) : (
            <span className="pointer-events-none rounded bg-[#0B1120]/75 px-1.5 py-0.5 font-mono tabular-nums text-[10px] text-slate-300/85">
              224×224
            </span>
          )}
        </div>

        {/* HUD Bottom Right Expand Button (Lightbox) */}
        <button
          type="button"
          data-no-pan="true"
          onClick={onZoomLightbox}
          aria-label={`Perbesar ${hudTopLeft}`}
          className="no-print absolute right-2 bottom-2 z-10 inline-flex items-center gap-1 rounded border border-slate-700/90 bg-[#0F172A]/90 px-2 py-1 font-mono text-[10px] text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-white"
        >
          <Maximize2 className="h-3 w-3" strokeWidth={1.75} />
          <span>Perbesar</span>
        </button>
      </div>
    </div>
  );
}

interface RadiologyViewerProps {
  mode: 'single' | 'compare';
  originalImageBase64: string;
  originalDimensions: { width: number; height: number };
  models: ModelPrediction[];
  settings: ViewerDisplaySettings;
  onChangeSettings: (updater: (prev: ViewerDisplaySettings) => ViewerDisplaySettings) => void;
  onOpenLightbox: (items: LightboxItem[], index: number) => void;
}

export function RadiologyViewer({
  mode,
  originalImageBase64,
  originalDimensions,
  models,
  settings,
  onChangeSettings,
  onOpenLightbox,
}: RadiologyViewerProps) {
  const [singleLayoutMode, setSingleLayoutMode] = useState<ViewerLayoutMode>('split');
  const [compareFocus, setCompareFocus] = useState<CompareFocusKey>('all');
  const [viewport, setViewport] = useState<ViewportTransform>(DEFAULT_VIEWPORT);

  useEffect(() => {
    setSingleLayoutMode('split');
    setCompareFocus('all');
    setViewport(DEFAULT_VIEWPORT);
  }, [mode, models.length]);

  const handleResetViewport = useCallback(() => {
    setViewport(DEFAULT_VIEWPORT);
  }, []);

  const modelByKey = new Map<ModelKey, ModelPrediction>(models.map((m) => [m.model_key, m]));
  const focusedCompareModel =
    compareFocus !== 'all' ? modelByKey.get(compareFocus) ?? models[0] : null;

  const isViewportModified = viewport.scale > 1.01;
  const isModified =
    settings.brightness !== DEFAULT_VIEWER_SETTINGS.brightness ||
    settings.contrast !== DEFAULT_VIEWER_SETTINGS.contrast ||
    settings.inverted !== DEFAULT_VIEWER_SETTINGS.inverted ||
    settings.thresholdPct !== DEFAULT_VIEWER_SETTINGS.thresholdPct ||
    settings.opacity !== DEFAULT_VIEWER_SETTINGS.opacity ||
    isViewportModified;

  const handleResetAll = () => {
    onChangeSettings(() => ({ ...DEFAULT_VIEWER_SETTINGS }));
    setViewport(DEFAULT_VIEWPORT);
  };

  const handleToggleHotspotFocus = () => {
    onChangeSettings((prev) => ({
      ...prev,
      thresholdPct: prev.thresholdPct > 0 ? 0 : 38,
    }));
  };

  const lightboxItems: LightboxItem[] = [
    {
      id: 'original',
      title: 'Citra CXR Asli',
      subtitle: `Masukan 224×224 RGB (Asli ${originalDimensions.width}×${originalDimensions.height} px)`,
      originalBase64: originalImageBase64,
    },
    ...models.map((m) => ({
      id: m.model_key,
      title: m.model_name,
      subtitle: `${m.target_layer} · ${m.paradigm}`,
      originalBase64: m.original_image_base64,
      heatmapBase64: m.gradcam_heatmap_base64,
      predictedClass: m.predicted_class,
      confidence: m.confidence,
    })),
  ];

  const isHotspotActive = settings.thresholdPct > 0;

  return (
    <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0B1120]">
      {/* Toolbar Row 1: View Mode / Compare Quick Pills + Opacity */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800 bg-[#0F172A] px-3 py-2">
        {mode === 'compare' ? (
          <div
            role="tablist"
            aria-label="Pilih Tampilan Model"
            className="flex flex-wrap items-center gap-1 rounded-md border border-slate-800 bg-[#0B1120] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={compareFocus === 'all'}
              onClick={() => setCompareFocus('all')}
              className={`inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                compareFocus === 'all'
                  ? 'bg-[#0F4C81] text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Semua 3 Model</span>
            </button>
            {COMPARE_PILL_ORDER.map((key) => {
              const m = modelByKey.get(key);
              if (!m) return null;
              const active = compareFocus === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCompareFocus(key)}
                  className={`inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[#0F4C81] text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Columns2 className="h-3 w-3 shrink-0 opacity-80" strokeWidth={1.75} />
                  <span>{m.model_name}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#0B1120] p-0.5">
            <button
              type="button"
              onClick={() => setSingleLayoutMode('split')}
              className={`inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                singleLayoutMode === 'split'
                  ? 'bg-[#0F4C81] text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Tirai Geser</span>
            </button>
            <button
              type="button"
              onClick={() => setSingleLayoutMode('side-by-side')}
              className={`inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                singleLayoutMode === 'side-by-side'
                  ? 'bg-[#0F4C81] text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Berdampingan</span>
            </button>
          </div>
        )}

        {/* Opacity Slider (Fixed Zoom Buttons Removed — Flexible Direct Image Zoom Active) */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.75} />
            <label
              htmlFor="viewer-opacity-slider"
              className="whitespace-nowrap text-[11px] text-slate-300"
            >
              Opasitas
            </label>
            <input
              id="viewer-opacity-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={settings.opacity}
              onChange={(e) =>
                onChangeSettings((prev) => ({ ...prev, opacity: Number(e.target.value) }))
              }
              className="pacs-slider w-20 sm:w-24"
            />
            <span className="w-8 shrink-0 whitespace-nowrap text-right font-mono tabular-nums text-[11px] font-semibold text-white">
              {settings.opacity}%
            </span>
          </div>
        </div>
      </div>

      {/* Toolbar Row 2: Real-Time DICOM Windowing (Brightness, Contrast, Invert) + Hotspot Threshold + Reset */}
      <div className="no-print flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-800/90 bg-[#0B1120]/90 px-3 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
          {/* Brightness (50% - 150%) */}
          <div className="flex items-center gap-1.5">
            <SunMedium className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.75} />
            <label htmlFor="viewer-brightness-slider" className="whitespace-nowrap text-slate-300">
              Kecerahan
            </label>
            <input
              id="viewer-brightness-slider"
              type="range"
              min={50}
              max={150}
              step={1}
              value={settings.brightness}
              onChange={(e) =>
                onChangeSettings((prev) => ({ ...prev, brightness: Number(e.target.value) }))
              }
              className="pacs-slider w-16 sm:w-20"
            />
            <span className="w-9 shrink-0 whitespace-nowrap text-right font-mono tabular-nums text-[10px] text-slate-200">
              {settings.brightness}%
            </span>
          </div>

          {/* Contrast (50% - 180%) */}
          <div className="flex items-center gap-1.5">
            <Contrast className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.75} />
            <label htmlFor="viewer-contrast-slider" className="whitespace-nowrap text-slate-300">
              Kontras
            </label>
            <input
              id="viewer-contrast-slider"
              type="range"
              min={50}
              max={180}
              step={1}
              value={settings.contrast}
              onChange={(e) =>
                onChangeSettings((prev) => ({ ...prev, contrast: Number(e.target.value) }))
              }
              className="pacs-slider w-16 sm:w-20"
            />
            <span className="w-9 shrink-0 whitespace-nowrap text-right font-mono tabular-nums text-[10px] text-slate-200">
              {settings.contrast}%
            </span>
          </div>

          {/* Invert Toggle */}
          <button
            type="button"
            onClick={() =>
              onChangeSettings((prev) => ({ ...prev, inverted: !prev.inverted }))
            }
            aria-pressed={settings.inverted}
            className={`inline-flex min-h-[28px] items-center gap-1 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
              settings.inverted
                ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
          >
            <span>Invert</span>
          </button>
        </div>

        {/* Hotspot Threshold Toggle + Slider + Reset */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleHotspotFocus}
            aria-pressed={isHotspotActive}
            className={`inline-flex min-h-[28px] items-center gap-1.5 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
              isHotspotActive
                ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
            title="Sembunyikan latar biru aktivasi rendah agar parenkim paru tetap tajam"
          >
            <Flame className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span>Fokus Area Panas</span>
          </button>

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="viewer-threshold-slider"
              className="whitespace-nowrap font-mono text-[10px] text-slate-400"
            >
              Ambang
            </label>
            <input
              id="viewer-threshold-slider"
              type="range"
              min={0}
              max={70}
              step={1}
              value={settings.thresholdPct}
              onChange={(e) =>
                onChangeSettings((prev) => ({ ...prev, thresholdPct: Number(e.target.value) }))
              }
              className="pacs-slider w-16 sm:w-20"
            />
            <span className="w-8 shrink-0 whitespace-nowrap text-right font-mono tabular-nums text-[10px] text-slate-200">
              {settings.thresholdPct}%
            </span>
          </div>

          <button
            type="button"
            onClick={handleResetAll}
            disabled={!isModified}
            className="inline-flex min-h-[28px] items-center gap-1 whitespace-nowrap rounded border border-slate-700 bg-slate-800/60 px-2 py-0.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            title="Kembalikan kecerahan, kontras, zoom, opasitas, dan ambang ke awal"
          >
            <RotateCcw className="h-3 w-3 shrink-0" strokeWidth={1.75} />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Radiograph Viewport Stage */}
      <div className="p-3 sm:p-4">
        {mode === 'single' && models[0] ? (
          singleLayoutMode === 'split' ? (
            <SplitCurtainStage
              model={models[0]}
              settings={settings}
              viewport={viewport}
              onChangeViewport={setViewport}
              onResetViewport={handleResetViewport}
              onZoomLightbox={() => onOpenLightbox(lightboxItems, 1)}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <SideBySideTile
                  originalBase64={originalImageBase64}
                  settings={settings}
                  viewport={viewport}
                  onChangeViewport={setViewport}
                  onResetViewport={handleResetViewport}
                  hudTopLeft="CITRA CXR ASLI"
                  hudSubLeft={`Asli ${originalDimensions.width}×${originalDimensions.height} px`}
                  onZoomLightbox={() => onOpenLightbox(lightboxItems, 0)}
                />
                <SideBySideTile
                  originalBase64={models[0].original_image_base64}
                  heatmapBase64={models[0].gradcam_heatmap_base64}
                  settings={settings}
                  viewport={viewport}
                  onChangeViewport={setViewport}
                  onResetViewport={handleResetViewport}
                  hudTopLeft={models[0].model_name.toUpperCase()}
                  hudSubLeft={`${models[0].target_layer} · ${formatDecimalId(models[0].confidence, 2)}%`}
                  badge={<SmallClassPill cxrClass={models[0].predicted_class} />}
                  onZoomLightbox={() => onOpenLightbox(lightboxItems, 1)}
                />
              </div>
              <p className="no-print mt-2 text-center font-mono text-[10px] text-slate-400">
                Scroll atau klik ganda pada rontgen untuk zoom sinkron di area pilihan · Seret untuk
                menggeser saat diperbesar
              </p>
            </>
          )
        ) : focusedCompareModel ? (
          <SplitCurtainStage
            model={focusedCompareModel}
            settings={settings}
            viewport={viewport}
            onChangeViewport={setViewport}
            onResetViewport={handleResetViewport}
            onZoomLightbox={() => {
              const idx = models.findIndex((m) => m.model_key === focusedCompareModel.model_key);
              onOpenLightbox(lightboxItems, idx >= 0 ? idx + 1 : 1);
            }}
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SideBySideTile
                originalBase64={originalImageBase64}
                settings={settings}
                viewport={viewport}
                onChangeViewport={setViewport}
                onResetViewport={handleResetViewport}
                hudTopLeft="CITRA CXR ASLI"
                hudSubLeft={`Asli ${originalDimensions.width}×${originalDimensions.height} px`}
                onZoomLightbox={() => onOpenLightbox(lightboxItems, 0)}
              />
              {models.map((m, idx) => (
                <SideBySideTile
                  key={m.model_key}
                  originalBase64={m.original_image_base64}
                  heatmapBase64={m.gradcam_heatmap_base64}
                  settings={settings}
                  viewport={viewport}
                  onChangeViewport={setViewport}
                  onResetViewport={handleResetViewport}
                  hudTopLeft={m.model_name.toUpperCase()}
                  hudSubLeft={`${m.target_layer} · ${formatDecimalId(m.confidence, 2)}%`}
                  badge={<SmallClassPill cxrClass={m.predicted_class} />}
                  onZoomLightbox={() => onOpenLightbox(lightboxItems, idx + 1)}
                />
              ))}
            </div>
            <p className="no-print mt-2 text-center font-mono text-[10px] text-slate-400">
              Scroll atau klik ganda pada salah satu citra untuk zoom sinkron ke-4 panel di titik
              pilihan · Seret untuk menggeser saat diperbesar
            </p>
          </>
        )}
      </div>

      {/* Bottom Dark Legend Bar */}
      <div className="space-y-1.5 border-t border-slate-800 bg-[#0F172A] px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2 font-mono tabular-nums text-[10px] text-slate-400">
          <span className="whitespace-nowrap">
            Rendah (0,00 · Biru{isHotspotActive ? ' — Transparan' : ''})
          </span>
          <span className="whitespace-nowrap text-slate-300">Sedang (0,50 · Hijau/Kuning)</span>
          <span className="whitespace-nowrap">Tinggi (1,00 · Merah)</span>
        </div>
        <div className="jet-colormap-bar h-2 w-full rounded-sm border border-slate-700/80" />
        <p className="text-[11px] leading-relaxed text-slate-400">
          <span className="font-semibold text-slate-200">Audit Parenkim Paru: </span>
          Aktifkan <strong className="text-slate-200">Fokus Area Panas</strong> untuk menyembunyikan
          latar biru beraktivitas rendah agar anatomi tulang rusuk dan parenkim paru tetap terlihat
          jelas di balik sorotan kuning–merah.
        </p>
      </div>
    </div>
  );
}
