import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Layers,
  RotateCcw,
  ScanEye,
} from 'lucide-react';
import {
  CLASS_STYLE_MAP,
  formatDecimalId,
  type AnalysisMode,
  type CXRClass,
  type ModelKey,
  type SessionHistoryItem,
} from '../types';
import type { BatchQueueProgress } from './InputPanel';

export interface DealtTarotCard {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  predictedClass: CXRClass | null;
  confidence: number | null;
  latencyMs?: number | null;
  modelSizeMb?: number | null;
  overlaySrc?: string | null;
  originalSrc?: string | null;
  badgeNote?: string;
  modelKey?: ModelKey;
  sessionEntry?: SessionHistoryItem;
}

function normalizeImageSrc(src?: string | null): string | null {
  if (!src) return null;
  if (
    src.startsWith('data:') ||
    src.startsWith('blob:') ||
    src.startsWith('http://') ||
    src.startsWith('https://') ||
    src.startsWith('/')
  ) {
    return src;
  }
  return `data:image/png;base64,${src}`;
}

export function toRoman(num: number): string {
  const table: [number, string][] = [
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.max(1, Math.floor(num));
  let out = '';
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function ClinicalReticleEmblem({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      viewBox="0 0 88 88"
      fill="none"
      aria-hidden="true"
      className={compact ? 'h-16 w-16' : 'h-24 w-24'}
    >
      {/* Outer calibration ring (archival gold) */}
      <circle cx="44" cy="44" r="36" stroke="#c8a86b" strokeOpacity="0.32" strokeWidth="1" />
      <circle
        cx="44"
        cy="44"
        r="24"
        stroke="#5bf4e6"
        strokeOpacity="0.38"
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      {/* Precision crosshair ticks */}
      <line x1="44" y1="2" x2="44" y2="16" stroke="#c8a86b" strokeOpacity="0.55" strokeWidth="1" />
      <line x1="44" y1="72" x2="44" y2="86" stroke="#c8a86b" strokeOpacity="0.55" strokeWidth="1" />
      <line x1="2" y1="44" x2="16" y2="44" stroke="#c8a86b" strokeOpacity="0.55" strokeWidth="1" />
      <line x1="72" y1="44" x2="86" y2="44" stroke="#c8a86b" strokeOpacity="0.55" strokeWidth="1" />
      {/* Geometric diamond frame */}
      <polygon
        points="44,24 64,44 44,64 24,44"
        stroke="#5bf4e6"
        strokeOpacity="0.45"
        strokeWidth="1"
      />
      {/* Luminous reticle focal point */}
      <circle cx="44" cy="44" r="3.5" fill="#5bf4e6" />
    </svg>
  );
}

interface DeckShuffleStageProps {
  mode: AnalysisMode;
  batchProgress?: BatchQueueProgress | null;
  previewUrl?: string | null;
  deckCount?: number;
}

export function DeckShuffleStage({
  mode,
  batchProgress,
  previewUrl,
  deckCount = 1,
}: DeckShuffleStageProps) {
  const shuffleCards = [
    { key: 'a', cls: 'cxr-shuffle-card-a', idx: '/0.1', roman: 'I' },
    { key: 'b', cls: 'cxr-shuffle-card-b', idx: '/0.2', roman: 'II' },
    { key: 'c', cls: 'cxr-shuffle-card-c', idx: '/0.3', roman: 'III' },
    { key: 'd', cls: 'cxr-shuffle-card-d', idx: '/0.4', roman: 'IV' },
    { key: 'e', cls: 'cxr-shuffle-card-e', idx: '/0.5', roman: 'V', isTop: true },
  ];

  const progressPct = batchProgress
    ? Math.min(100, Math.round((batchProgress.current / batchProgress.total) * 100))
    : null;

  return (
    <section
      aria-busy="true"
      aria-live="polite"
      className="flex flex-1 flex-col overflow-hidden rounded-[2px] border border-[#dfd6c3] bg-[#fbf9f4] dark:border-[#c8a86b]/20 dark:bg-[#101a21]"
    >
      {/* Top Tactical Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c3] bg-[#f3eee2] px-5 py-3 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
        <div className="inline-flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
          <span className="caption-mono text-[10px] font-semibold uppercase text-[#16242d] dark:text-[#edf3f5]">
            MENGOCOK DEK INFERENSI
          </span>
        </div>
        <span className="caption-mono text-[10px] uppercase text-[#596870] dark:text-[#8fa3ad]">
          {batchProgress
            ? `ANTRIAN ${batchProgress.current}/${batchProgress.total} CITRA`
            : mode === 'compare'
              ? 'KOMPARASI 3 ARSITEKTUR'
              : `MODEL TUNGGAL · ${deckCount} KARTU`}
        </span>
      </div>

      {/* Center Riffle Shuffle Arena */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10">
        <div className="relative flex h-[268px] w-full max-w-[380px] items-center justify-center sm:h-[296px]">
          {shuffleCards.map((card) => (
            <div
              key={card.key}
              className={`absolute h-[234px] w-[136px] rounded-[4px] border border-[#c8a86b]/45 bg-[#0d171f] text-[#e9dfc8] sm:h-[260px] sm:w-[152px] ${card.cls}`}
            >
              {/* Inner hairline border */}
              <div className="pointer-events-none absolute inset-1.5 rounded-[2px] border border-[#c8a86b]/25" />

              <div className="relative flex h-full flex-col justify-between p-3">
                <div className="flex items-center justify-between caption-mono text-[9px] text-[#aaaaaa]">
                  <span>{card.roman}</span>
                  <span>{card.idx}</span>
                </div>

                <div className="flex flex-1 items-center justify-center">
                  {card.isTop && previewUrl ? (
                    <div className="relative h-24 w-24 overflow-hidden rounded-[2px] border border-white/20 bg-[#080f14] sm:h-28 sm:w-28">
                      <img
                        src={previewUrl}
                        alt="Citra CXR sedang diproses"
                        className="h-full w-full object-contain opacity-80"
                      />
                      <div className="pointer-events-none absolute inset-0 border border-[#5bf4e6]/35" />
                    </div>
                  ) : (
                    <ClinicalReticleEmblem compact />
                  )}
                </div>

                <div className="flex items-center justify-between caption-mono text-[8px] uppercase text-[#aaaaaa]">
                  <span>CXR-CNN</span>
                  <span className="h-1.5 w-1.5 rounded-full bg-[#5bf4e6]" />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 max-w-md text-center">
          <h2 className="text-base font-normal tracking-[-0.02em] text-[#16242d] dark:text-[#edf3f5] sm:text-lg">
            {batchProgress
              ? `Memproses Citra ${batchProgress.current} dari ${batchProgress.total}`
              : mode === 'compare'
                ? 'Menjalankan Inferensi 3 Model & Memetakan Grad-CAM'
                : 'Menjalankan Inferensi CNN & Memetakan Grad-CAM'}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#596870] dark:text-[#8fa3ad]">
            {batchProgress ? (
              <>
                Berkas aktif:{' '}
                <span className="font-mono text-[#16242d] dark:text-[#edf3f5]">
                  {batchProgress.currentFilename}
                </span>
                . Setelah seluruh antrian selesai, kartu hasil akan dibagikan satu per satu.
              </>
            ) : (
              'Kartu hasil prediksi dan peta aktivasi Grad-CAM akan dibagikan secara tertutup begitu inferensi selesai.'
            )}
          </p>
        </div>

        {batchProgress && progressPct !== null && (
          <div className="mt-5 w-full max-w-sm">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="caption-mono text-[10px] uppercase text-[#596870] dark:text-[#8fa3ad]">
                PROGRES ANTRIAN
              </span>
              <span className="font-mono tabular-nums font-semibold text-[#2b5945] dark:text-[#5bf4e6]">
                {progressPct}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#e4dccb] dark:bg-white/10">
              <div
                className="h-full bg-[#2b5945] transition-all duration-300 dark:bg-[#5bf4e6]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Telemetry Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#dfd6c3] bg-[#f3eee2] px-5 py-2.5 caption-mono text-[10px] uppercase text-[#596870] dark:border-[#c8a86b]/20 dark:bg-[#0c141a] dark:text-[#8fa3ad]">
        <span>PIPELINE INFERENSI AKTIF</span>
        <span className="text-[#16242d] dark:text-[#edf3f5]">
          224 × 224 RGB · ONNX RUNTIME · GRAD-CAM JET
        </span>
      </div>
    </section>
  );
}

interface DealtCardSpreadProps {
  cards: DealtTarotCard[];
  spreadTitle: string;
  spreadSubtitle: string;
  dealKey: string;
  initialAllFlipped?: boolean;
  onInspectCard: (card: DealtTarotCard) => void;
  onOpenFullWorkstation: () => void;
}

export function DealtCardSpread({
  cards,
  spreadTitle,
  spreadSubtitle,
  dealKey,
  initialAllFlipped = false,
  onInspectCard,
  onOpenFullWorkstation,
}: DealtCardSpreadProps) {
  const [flippedMap, setFlippedMap] = useState<Record<string, boolean>>(() => {
    if (!initialAllFlipped) return {};
    const map: Record<string, boolean> = {};
    for (const card of cards) map[card.id] = true;
    return map;
  });

  useEffect(() => {
    if (!initialAllFlipped) {
      setFlippedMap({});
      return;
    }
    const map: Record<string, boolean> = {};
    for (const card of cards) map[card.id] = true;
    setFlippedMap(map);
  }, [dealKey, initialAllFlipped]);

  const flippedCount = cards.filter((c) => Boolean(flippedMap[c.id])).length;
  const allFlipped = cards.length > 0 && flippedCount === cards.length;

  const toggleCard = (id: string) => {
    setFlippedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleAll = () => {
    if (allFlipped) {
      setFlippedMap({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const card of cards) {
      next[card.id] = true;
    }
    setFlippedMap(next);
  };

  const gridClass =
    cards.length === 1
      ? 'mx-auto grid max-w-[280px] grid-cols-1 gap-5'
      : cards.length === 2
        ? 'mx-auto grid max-w-[580px] grid-cols-1 gap-5 sm:grid-cols-2'
        : 'grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3';

  return (
    <section className="flex flex-1 flex-col overflow-hidden rounded-[2px] border border-[#dfd6c3] bg-[#fbf9f4] dark:border-[#c8a86b]/20 dark:bg-[#101a21]">
      {/* Spread Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dfd6c3] bg-[#f3eee2] px-5 py-3.5 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="caption-mono inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#16242d] dark:text-[#edf3f5]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
              <span>KARTU HASIL DIBAGIKAN</span>
            </span>
            <span className="rounded-[2px] border border-[#c5b694]/70 bg-[#fbf9f4] px-2 py-0.5 caption-mono tabular-nums text-[10px] font-medium text-[#16242d] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5]">
              {flippedCount}/{cards.length} TERBUKA
            </span>
          </div>
          <h2 className="mt-1 text-sm font-semibold text-[#16242d] dark:text-[#edf3f5]">
            {spreadTitle}
          </h2>
          <p className="mt-0.5 text-xs text-[#596870] dark:text-[#8fa3ad]">{spreadSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleAll}
            className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#162731] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white dark:active:bg-[#2c6415] dark:active:text-white"
          >
            {allFlipped ? (
              <>
                <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Tutup Semua</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>
                  {cards.length === 1 ? 'Buka Kartu' : `Buka Semua (${cards.length})`}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenFullWorkstation}
            className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-3 py-1.5 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10"
          >
            <Layers className="h-3.5 w-3.5 text-[#596870] dark:text-[#8fa3ad]" strokeWidth={1.75} />
            <span>Workstation Penuh</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Dealt Cards Spread Table */}
      <div className="flex-1 p-5">
        <div className={gridClass}>
          {cards.map((card, idx) => {
            const isFlipped = Boolean(flippedMap[card.id]);
            const roman = toRoman(idx + 1);
            const decimalIdx = `/0.${idx + 1}`;
            const style = card.predictedClass ? CLASS_STYLE_MAP[card.predictedClass] : null;
            const imageSrc = normalizeImageSrc(card.overlaySrc) || normalizeImageSrc(card.originalSrc);

            return (
              <div
                key={`${dealKey}-${card.id}`}
                className="cxr-card-deal-in cxr-card-scene mx-auto h-[480px] w-full max-w-[288px] sm:max-w-none"
                style={{ animationDelay: `${Math.min(idx, 12) * 110}ms` }}
              >
                <div className={`cxr-card-inner ${isFlipped ? 'is-flipped' : ''}`}>
                  {/* FACE DOWN (CARD BACK) */}
                  <button
                    type="button"
                    onClick={() => toggleCard(card.id)}
                    aria-pressed={isFlipped}
                    aria-label={`Balik kartu ${roman}: ${card.title}`}
                    className="cxr-card-face group flex h-full w-full flex-col justify-between rounded-[4px] border border-[#c8a86b]/45 bg-[#0d171f] p-4 text-left text-[#edf3f5] transition-all duration-200 hover:-translate-y-1 hover:border-[#5bf4e6]/75 focus-visible:outline-2 dark:hover:shadow-[0_0_28px_rgba(91,244,230,0.16)]"
                  >
                    {/* Inner double hairline frame */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2 rounded-[2px] border border-[#c8a86b]/25 transition-colors group-hover:border-[#c8a86b]/50"
                    />

                    {/* Card Back Top Row */}
                    <div className="relative flex items-center justify-between caption-mono text-[10px] text-[#c8a86b]/85">
                      <span className="font-semibold text-[#e9dfc8]">KARTU {roman}</span>
                      <span>{decimalIdx}</span>
                    </div>

                    {/* Center Clinical Reticle */}
                    <div className="relative flex flex-1 flex-col items-center justify-center gap-3">
                      <div className="text-white transition-transform duration-300 group-hover:scale-105">
                        <ClinicalReticleEmblem />
                      </div>
                      <div className="max-w-full px-2 text-center">
                        <div className="truncate text-xs font-semibold text-white">
                          {card.title}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[10px] text-[#aaaaaa]">
                          {card.subtitle}
                        </div>
                      </div>
                    </div>

                    {/* Card Back Footer Cue */}
                    <div className="relative flex items-center justify-between border-t border-white/15 pt-2.5 caption-mono text-[10px] uppercase text-[#aaaaaa] transition-colors group-hover:text-white">
                      <span>KLIK UNTUK BALIK</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                        strokeWidth={1.75}
                      />
                    </div>
                  </button>

                  {/* FACE UP (REVEALED RESULT CARD) */}
                  <div className="cxr-card-face cxr-card-front flex h-full w-full flex-col overflow-hidden rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] text-[#16242d] dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5]">
                    {/* Card Front Top Bar */}
                    <div className="flex items-center justify-between gap-2 border-b border-[#dfd6c3] bg-[#f3eee2] px-3 py-2 dark:border-[#c8a86b]/20 dark:bg-[#15232d]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="caption-mono text-[10px] font-semibold text-[#596870] dark:text-[#8fa3ad]">
                            {roman}
                          </span>
                          <span className="truncate text-xs font-semibold text-[#16242d] dark:text-[#edf3f5]">
                            {card.title}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleCard(card.id)}
                        title="Tutup kembali kartu"
                        aria-label={`Tutup kembali kartu ${roman}`}
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] text-[#596870] transition-colors hover:bg-white hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:bg-[#101a21] dark:hover:text-white"
                      >
                        <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                      </button>
                    </div>

                    {/* Optical Grad-CAM Preview */}
                    <div className="relative h-[222px] w-full shrink-0 border-b border-[#dfd6c3] bg-[#080f14] dark:border-[#c8a86b]/20">
                      {imageSrc ? (
                        <img
                          src={imageSrc}
                          alt={`Hasil Grad-CAM ${card.title}`}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[11px] text-[#aaaaaa]">
                          Pratinjau tidak tersedia
                        </div>
                      )}
                      {card.badgeNote && (
                        <span className="absolute top-2 left-2 rounded-[2px] border border-white/20 bg-[#0d171f]/90 px-1.5 py-0.5 caption-mono text-[9px] uppercase text-white">
                          {card.badgeNote}
                        </span>
                      )}
                      <span className="absolute right-2 bottom-2 rounded-[2px] border border-white/15 bg-[#0d171f]/85 px-1.5 py-0.5 caption-mono text-[9px] text-[#aaaaaa]">
                        GRAD-CAM
                      </span>
                    </div>

                    {/* Prediction & Clinical Telemetry */}
                    <div className="flex flex-1 flex-col justify-between p-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          {card.predictedClass && style ? (
                            <span
                              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border px-2 py-0.5 text-[11px] font-semibold ${style.bg} ${style.text} ${style.border}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${style.dotColor}`} />
                              <span>{card.predictedClass}</span>
                            </span>
                          ) : (
                            <span className="inline-flex whitespace-nowrap rounded-[2px] border border-[#c5b694] px-2 py-0.5 text-[11px] font-semibold text-[#596870] dark:border-[#c8a86b]/40 dark:text-[#8fa3ad]">
                              Berbeda
                            </span>
                          )}

                          {card.confidence !== null && (
                            <span className="whitespace-nowrap font-mono tabular-nums text-sm font-semibold text-[#16242d] dark:text-[#edf3f5]">
                              {formatDecimalId(card.confidence, 2)}%
                            </span>
                          )}
                        </div>

                        <div
                          className="mt-2 truncate font-mono text-[10px] text-[#596870] dark:text-[#8fa3ad]"
                          title={card.subtitle}
                        >
                          {card.subtitle}
                        </div>

                        {(card.latencyMs != null || card.modelSizeMb != null) && (
                          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#e8e0cf] pt-1.5 font-mono tabular-nums text-[10px] dark:border-white/10">
                            {card.latencyMs != null && (
                              <span className="text-[#2b5945] dark:text-[#5bf4e6]">
                                {formatDecimalId(card.latencyMs, 2)} ms
                              </span>
                            )}
                            {card.modelSizeMb != null && (
                              <span className="text-[#596870] dark:text-[#8fa3ad]">
                                {formatDecimalId(card.modelSizeMb, 2)} MB
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspectCard(card)}
                        className="mt-2.5 inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-[4px] bg-[#162731] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white dark:active:bg-[#2c6415] dark:active:text-white"
                      >
                        <ScanEye className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>Inspeksi Grad-CAM</span>
                        <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#dfd6c3] bg-[#f3eee2] px-5 py-3 text-xs text-[#596870] dark:border-[#c8a86b]/20 dark:bg-[#0c141a] dark:text-[#8fa3ad]">
        <span>
          {flippedCount === 0
            ? 'Klik kartu mana saja untuk membalik 3D, atau tekan "Buka Semua" di atas.'
            : 'Klik "Inspeksi Grad-CAM" pada kartu untuk membuka viewer interaktif, simpan Google Drive, dan cetak PDF A4.'}
        </span>
        {flippedCount > 0 && (
          <button
            type="button"
            onClick={onOpenFullWorkstation}
            className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-[#16242d] underline-offset-4 hover:underline dark:text-[#edf3f5]"
          >
            <span>Buka Workstation Penuh</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        )}
      </div>
    </section>
  );
}
