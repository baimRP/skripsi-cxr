import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Contrast,
  Flame,
  RotateCcw,
  SlidersHorizontal,
  SunMedium,
  X,
} from 'lucide-react';
import { CLASS_STYLE_MAP, formatDecimalId, type CXRClass } from '../types';
import { HeatmapCanvas } from './HeatmapCanvas';
import {
  buildRadiographFilter,
  DEFAULT_VIEWER_SETTINGS,
  DEFAULT_VIEWPORT,
  formatFlexibleZoom,
  panViewportByPixels,
  zoomViewportAtClientPoint,
  type ViewerDisplaySettings,
  type ViewportTransform,
} from './RadiologyViewer';

export interface LightboxItem {
  id: string;
  title: string;
  subtitle: string;
  originalBase64: string;
  heatmapBase64?: string;
  predictedClass?: CXRClass;
  confidence?: number;
}

interface GradCAMLightboxProps {
  items: LightboxItem[];
  activeIndex: number | null;
  settings: ViewerDisplaySettings;
  onChangeSettings: (updater: (prev: ViewerDisplaySettings) => ViewerDisplaySettings) => void;
  onSelectIndex: (index: number) => void;
  onClose: () => void;
}

export function GradCAMLightbox({
  items,
  activeIndex,
  settings,
  onChangeSettings,
  onSelectIndex,
  onClose,
}: GradCAMLightboxProps) {
  const [viewport, setViewport] = useState<ViewportTransform>(DEFAULT_VIEWPORT);
  const [isPanning, setIsPanning] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const didPanDragRef = useRef<boolean>(false);
  const pinchStateRef = useRef<{ dist: number; scale: number } | null>(null);
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  const isOpen = activeIndex !== null && items[activeIndex] !== undefined;

  useEffect(() => {
    setViewport(DEFAULT_VIEWPORT);
  }, [activeIndex, isOpen]);

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowRight' && items.length > 1) {
        onSelectIndex((activeIndex + 1) % items.length);
      } else if (event.key === 'ArrowLeft' && items.length > 1) {
        onSelectIndex((activeIndex - 1 + items.length) % items.length);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activeIndex, items.length, onClose, onSelectIndex]);

  // Attach non-passive wheel & pinch listeners directly on the radiograph stage
  useEffect(() => {
    if (!isOpen) return;
    const el = stageRef.current;
    if (!el) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = event.deltaY < 0 ? 1.16 : 1 / 1.16;
      setViewport((prev) =>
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
        setViewport((prev) => zoomViewportAtClientPoint(prev, nextScale, midX, midY, rect));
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
  }, [isOpen, activeIndex]);

  if (!isOpen || activeIndex === null) return null;

  const current = items[activeIndex];
  const hasHeatmap = Boolean(current.heatmapBase64);
  const classStyle = current.predictedClass ? CLASS_STYLE_MAP[current.predictedClass] : null;
  const isZoomed = viewport.scale > 1.01;
  const cxrFilter = buildRadiographFilter(settings);
  const isHotspotActive = settings.thresholdPct > 0;
  const transformCss = `translate(${viewport.tx}%, ${viewport.ty}%) scale(${viewport.scale})`;

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button[data-no-pan="true"]')) return;
    if (pinchStateRef.current) return;
    pointerDownPosRef.current = { x: event.clientX, y: event.clientY };
    didPanDragRef.current = false;
    if (!isZoomed) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsPanning(true);
    lastPointerRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanning || !lastPointerRef.current || !stageRef.current) return;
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
    const rect = stageRef.current.getBoundingClientRect();
    setViewport((prev) => panViewportByPixels(prev, dx, dy, rect));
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
      stageRef.current
    ) {
      const moved = Math.hypot(
        event.clientX - pointerDownPosRef.current.x,
        event.clientY - pointerDownPosRef.current.y
      );
      if (moved <= 4) {
        const rect = stageRef.current.getBoundingClientRect();
        setViewport((prev) =>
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
    if ((event.target as HTMLElement).closest('button[data-no-pan="true"]')) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    setViewport((prev) =>
      prev.scale > 1.05
        ? DEFAULT_VIEWPORT
        : zoomViewportAtClientPoint(prev, 2.5, event.clientX, event.clientY, rect)
    );
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#090E1A]/90 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Tampilan diperbesar ${current.title}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-700/90 bg-[#0B1120] text-slate-100 shadow-[0_20px_50px_rgba(0,0,0,0.55)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Dark PACS Toolbar — locked single-row layout so model switcher never jumps */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-[#0F172A] px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="truncate text-sm font-semibold text-white">{current.title}</div>
              {current.predictedClass && classStyle && (
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold ${classStyle.bg} ${classStyle.text} ${classStyle.border}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${classStyle.dotColor}`} />
                  <span>{current.predictedClass}</span>
                  {current.confidence !== undefined && (
                    <span className="font-mono tabular-nums">
                      · {formatDecimalId(current.confidence, 2)}%
                    </span>
                  )}
                </span>
              )}
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
              {current.subtitle}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {items.length > 1 && (
              <div className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-[#0B1120] p-1 md:flex">
                {items.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectIndex(idx)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      idx === activeIndex
                        ? 'bg-[#0F4C81] text-white'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/70 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
              aria-label="Tutup tampilan diperbesar"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Main Radiograph Stage (Flexible Direct Cursor-Targeted Zoom & Drag Pan) */}
        <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-[#0B1120] p-4 sm:p-5">
          {items.length > 1 && (
            <button
              type="button"
              onClick={() => onSelectIndex((activeIndex - 1 + items.length) % items.length)}
              className="absolute left-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0F172A]/90 text-slate-200 transition-colors hover:bg-slate-800"
              aria-label="Citra sebelumnya"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
            </button>
          )}

          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={handleDoubleClick}
            className={`relative aspect-square w-full max-w-[min(54vh,480px)] touch-none select-none overflow-hidden rounded-lg border border-slate-800 bg-[#0B1120] ${
              isPanning ? 'cursor-grabbing' : isZoomed ? 'cursor-grab' : 'cursor-zoom-in'
            }`}
          >
            <div
              className={`relative h-full w-full ${
                isPanning ? '' : 'transition-transform duration-100 ease-out'
              }`}
              style={{ transform: transformCss, transformOrigin: 'center center' }}
            >
              <img
                src={current.originalBase64}
                alt={current.title}
                draggable={false}
                className="pointer-events-none block h-full w-full object-contain"
                style={{ filter: cxrFilter }}
              />
              {hasHeatmap && current.heatmapBase64 && (
                <HeatmapCanvas
                  heatmapBase64={current.heatmapBase64}
                  opacity={settings.opacity}
                  thresholdPct={settings.thresholdPct}
                  alt={`Peta aktivasi Grad-CAM ${current.title}`}
                />
              )}
            </div>

            <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
              {isZoomed ? (
                <button
                  type="button"
                  data-no-pan="true"
                  onClick={() => setViewport(DEFAULT_VIEWPORT)}
                  className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/50 bg-[#0F172A]/90 px-2 py-0.5 font-mono tabular-nums text-[10px] font-medium text-[#38BDF8] transition-colors hover:bg-slate-800 hover:text-white"
                  title="Reset zoom ke 1×"
                >
                  <span>{formatFlexibleZoom(viewport.scale)}</span>
                  <RotateCcw className="h-2.5 w-2.5" strokeWidth={1.75} />
                </button>
              ) : (
                <div className="pointer-events-none rounded bg-[#0B1120]/75 px-2 py-0.5 font-mono tabular-nums text-[10px] text-slate-200/90">
                  224×224
                  {settings.inverted ? ' · INVERT' : ''}
                </div>
              )}
            </div>
          </div>

          <p className="mt-2 text-center font-mono text-[10px] text-slate-400">
            Scroll atau klik ganda pada foto untuk zoom di titik pilihan · Seret untuk menggeser
            saat diperbesar
          </p>

          {items.length > 1 && (
            <button
              type="button"
              onClick={() => onSelectIndex((activeIndex + 1) % items.length)}
              className="absolute right-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0F172A]/90 text-slate-200 transition-colors hover:bg-slate-800"
              aria-label="Citra berikutnya"
            >
              <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Mobile / Narrow Tablet item switcher */}
        {items.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-800 bg-[#0F172A] px-4 py-2 md:hidden">
            {items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectIndex(idx)}
                className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium ${
                  idx === activeIndex
                    ? 'bg-[#0F4C81] text-white'
                    : 'border border-slate-700 bg-slate-800/50 text-slate-300'
                }`}
              >
                {item.title}
              </button>
            ))}
          </div>
        )}

        {/* Bottom Dark PACS Controls (Windowing + Opacity + Hotspot Threshold + Reset) */}
        <div className="space-y-2.5 border-t border-slate-800 bg-[#0F172A] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Brightness, Contrast, Invert */}
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <div className="flex items-center gap-1.5">
                <SunMedium className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                <span className="text-slate-300">Kecerahan</span>
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={settings.brightness}
                  onChange={(e) =>
                    onChangeSettings((prev) => ({ ...prev, brightness: Number(e.target.value) }))
                  }
                  aria-label="Kecerahan"
                  className="pacs-slider w-16"
                />
                <span className="w-8 font-mono tabular-nums text-[10px] text-slate-300">
                  {settings.brightness}%
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <Contrast className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                <span className="text-slate-300">Kontras</span>
                <input
                  type="range"
                  min={50}
                  max={180}
                  value={settings.contrast}
                  onChange={(e) =>
                    onChangeSettings((prev) => ({ ...prev, contrast: Number(e.target.value) }))
                  }
                  aria-label="Kontras"
                  className="pacs-slider w-16"
                />
                <span className="w-8 font-mono tabular-nums text-[10px] text-slate-300">
                  {settings.contrast}%
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  onChangeSettings((prev) => ({ ...prev, inverted: !prev.inverted }))
                }
                className={`min-h-[28px] rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  settings.inverted
                    ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                    : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white'
                }`}
              >
                Invert
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onChangeSettings(() => ({ ...DEFAULT_VIEWER_SETTINGS }));
                setViewport(DEFAULT_VIEWPORT);
              }}
              className="inline-flex min-h-[28px] items-center gap-1 rounded border border-slate-700 bg-slate-800/70 px-2.5 py-0.5 text-[11px] text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
              <span>Reset</span>
            </button>
          </div>

          {hasHeatmap && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-2 text-[11px]">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                <span className="text-slate-300">Opasitas</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.opacity}
                  onChange={(e) =>
                    onChangeSettings((prev) => ({ ...prev, opacity: Number(e.target.value) }))
                  }
                  aria-label="Opasitas heatmap lightbox"
                  className="pacs-slider w-24 sm:w-32"
                />
                <span className="w-8 font-mono tabular-nums font-semibold text-white">
                  {settings.opacity}%
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onChangeSettings((prev) => ({
                      ...prev,
                      thresholdPct: prev.thresholdPct > 0 ? 0 : 38,
                    }))
                  }
                  className={`inline-flex min-h-[28px] items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    isHotspotActive
                      ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                      : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Fokus Area Panas</span>
                </button>
                <input
                  type="range"
                  min={0}
                  max={70}
                  value={settings.thresholdPct}
                  onChange={(e) =>
                    onChangeSettings((prev) => ({ ...prev, thresholdPct: Number(e.target.value) }))
                  }
                  aria-label="Ambang aktivasi"
                  className="pacs-slider w-20"
                />
                <span className="w-8 font-mono tabular-nums text-[10px] text-slate-300">
                  {settings.thresholdPct}%
                </span>
              </div>
            </div>
          )}

          <div className="space-y-1">
            <div className="jet-colormap-bar h-2 w-full rounded-sm border border-slate-700" />
            <div className="flex items-center justify-between font-mono tabular-nums text-[10px] text-slate-400">
              <span>Rendah (0,00 · Biru)</span>
              <span>Sedang (0,50 · Hijau/Kuning)</span>
              <span>Tinggi (1,00 · Merah)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
