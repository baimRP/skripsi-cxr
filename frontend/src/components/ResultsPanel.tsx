import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  CloudUpload,
  CopyPlus,
  Cpu,
  FileText,
  HardDrive,
  KeyRound,
  Layers,
  Loader2,
  Printer,
  ScanEye,
  Stethoscope,
} from 'lucide-react';
import {
  CLASS_ORDER,
  CLASS_STYLE_MAP,
  MODEL_SELECT_ORDER,
  formatDecimalId,
  type AnalysisMode,
  type CXRClass,
  type ModelPrediction,
  type PredictResponse,
} from '../types';
import { GradCAMLightbox, type LightboxItem } from './GradCAMLightbox';
import {
  DEFAULT_VIEWER_SETTINGS,
  RadiologyViewer,
  type ViewerDisplaySettings,
  type ViewerImageNavigation,
} from './RadiologyViewer';
import { TradeOffPanel } from './TradeOffPanel';

export interface PredictionErrorState {
  message: string;
  isValidation: boolean;
}

export type DriveSaveStatus =
  | 'unsaved'
  | 'saving'
  | 'saved'
  | 'already_in_drive'
  | 'error';

type ResultTab = 'visual' | 'metrics' | 'full';

interface ResultsPanelProps {
  data: PredictResponse | null;
  caseCode: string;
  previewUrl?: string | null;
  isSubmitting: boolean;
  isReconstructingGradCAM?: boolean;
  canSaveToDrive: boolean;
  mode: AnalysisMode;
  error: PredictionErrorState | null;
  driveSaveStatus: DriveSaveStatus;
  driveSaveError: string | null;
  driveSaveAuthExpired: boolean;
  onSaveToDrive?: () => void;
  onRenewAndSaveToDrive?: () => void;
  onRetryInspect?: () => void;
  imageNavigation?: ViewerImageNavigation;
}

function ClassBadge({
  cxrClass,
  size = 'md',
}: {
  cxrClass: CXRClass;
  size?: 'sm' | 'md';
}) {
  const style = CLASS_STYLE_MAP[cxrClass];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border font-semibold ${style.bg} ${style.text} ${style.border} ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-3 py-1 text-sm'
      }`}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${style.dotColor}`} />
      <span>{cxrClass}</span>
    </span>
  );
}

function ProbabilityBars({
  probabilities,
  predictedClass,
  animationKey,
  compact = false,
}: {
  probabilities: Record<CXRClass, number>;
  predictedClass: CXRClass;
  animationKey: string;
  compact?: boolean;
}) {
  const [filled, setFilled] = useState(false);

  useEffect(() => {
    setFilled(false);
    const frameId = requestAnimationFrame(() => {
      setFilled(true);
    });
    return () => cancelAnimationFrame(frameId);
  }, [animationKey]);

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      {CLASS_ORDER.map((cls) => {
        const pct = probabilities[cls] ?? 0;
        const isPredicted = cls === predictedClass;
        const style = CLASS_STYLE_MAP[cls];
        const targetWidth = Math.min(100, Math.max(0, pct));

        return (
          <div key={cls}>
            <div className="mb-1 flex items-center justify-between gap-2 text-xs">
              <span
                className={
                  isPredicted
                    ? 'font-semibold text-[#1e2124] dark:text-white'
                    : 'font-normal text-[#767676] dark:text-[#aaaaaa]'
                }
              >
                {cls}
                {isPredicted && (
                  <span className="ml-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#2b5945] dark:text-[#5eb88e]">
                    (Prediksi)
                  </span>
                )}
              </span>
              <span
                className={`whitespace-nowrap font-mono tabular-nums ${
                  isPredicted
                    ? 'font-semibold text-[#1e2124] dark:text-white'
                    : 'text-[#767676] dark:text-[#aaaaaa]'
                }`}
              >
                {formatDecimalId(pct, 2)}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#e5e5e5] dark:bg-white/10">
              <div
                className={`h-full transition-all duration-500 ease-out ${
                  isPredicted ? style.barColor : 'bg-[#aaaaaa] dark:bg-white/30'
                }`}
                style={{ width: filled ? `${targetWidth}%` : '0%' }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DriveSaveActions({
  status,
  canSave,
  onSave,
}: {
  status: DriveSaveStatus;
  canSave: boolean;
  onSave?: () => void;
}) {
  if (status === 'saving') {
    return (
      <button
        type="button"
        disabled
        className="inline-flex min-h-[34px] cursor-not-allowed items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#1e2124]/80 px-3 py-1 text-xs font-medium text-white dark:bg-white/75 dark:text-[#1e2124]"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
        <span>Menyimpan ke Drive...</span>
      </button>
    );
  }

  if (status === 'saved') {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <span className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#2b5945]/50 bg-[#f7f7f7] px-3 py-1 text-xs font-semibold text-[#1e2124] dark:border-[#4c9674]/60 dark:bg-[#25292e] dark:text-white">
          <span className="h-2 w-2 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
          <span>Tersimpan di Google Drive</span>
        </span>
        <Link
          to="/riwayat"
          className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 py-1 text-xs font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
        >
          <span>Lihat Riwayat</span>
          <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
        </Link>
      </div>
    );
  }

  if (status === 'already_in_drive') {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <span className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#2b5945]/50 bg-[#f7f7f7] px-2.5 py-1 text-xs font-medium text-[#1e2124] dark:border-[#4c9674]/60 dark:bg-[#25292e] dark:text-white">
          <Cloud className="h-3.5 w-3.5 text-[#2b5945] dark:text-[#5eb88e]" strokeWidth={1.75} />
          <span>Sudah Ada di Google Drive</span>
        </span>
        <Link
          to="/riwayat"
          className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 py-1 text-xs font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
        >
          <span>Riwayat</span>
          <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
        </Link>
        {onSave && (
          <button
            type="button"
            disabled={!canSave}
            onClick={onSave}
            className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 py-1 text-xs font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
            title="Simpan hasil inspeksi ini sebagai entri baru di Google Drive"
          >
            <CopyPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Simpan sebagai Entri Baru</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={!canSave || !onSave}
      onClick={onSave}
      className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#1e2124] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#1e1f2b] active:bg-[#2c6415] disabled:cursor-not-allowed disabled:bg-[#aaaaaa] dark:bg-white dark:text-[#1e2124] dark:hover:bg-[#f7f7f7] dark:active:bg-[#2c6415] dark:active:text-white dark:disabled:bg-white/20 dark:disabled:text-[#767676]"
      title="Unggah citra asli dan arsipkan hasil analisis langsung ke folder pilihan Anda di Google Drive"
    >
      <CloudUpload className="h-3.5 w-3.5" strokeWidth={1.75} />
      <span>Simpan ke Google Drive</span>
    </button>
  );
}

function DriveStatusSubNotice({
  status,
  errorText,
  isAuthExpired,
  onSave,
  onRenewAndSave,
}: {
  status: DriveSaveStatus;
  errorText: string | null;
  isAuthExpired: boolean;
  onSave?: () => void;
  onRenewAndSave?: () => void;
}) {
  if (status === 'unsaved') {
    return (
      <div className="mb-3 flex items-center gap-1.5 text-[11px] text-[#767676] dark:text-[#aaaaaa]">
        <CloudUpload className="h-3.5 w-3.5 shrink-0 text-[#1e2124] dark:text-white" strokeWidth={1.75} />
        <span>
          Hasil ini belum diarsipkan ke Google Drive. Lengkapi Kode Kasus atau Catatan Klinis bila
          perlu, lalu tekan <strong className="text-[#1e2124] dark:text-white">Simpan ke Google Drive</strong>.
        </span>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div
        role="alert"
        className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#9a6700]/55 bg-white px-3 py-2 text-xs text-[#1e2124] dark:border-[#d99b26]/55 dark:bg-[#25292e] dark:text-white"
      >
        <div className="flex items-start gap-2">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-[#9a6700] dark:text-[#e8ad38]" strokeWidth={1.75} />
          <span>{errorText || 'Gagal menyimpan hasil analisis ke Google Drive.'}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {isAuthExpired && onRenewAndSave && (
            <button
              type="button"
              onClick={onRenewAndSave}
              className="inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#1e2124] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1e1f2b] dark:bg-white dark:text-[#1e2124]"
            >
              <KeyRound className="h-3 w-3" strokeWidth={1.75} />
              <span>Perbarui Sesi Google</span>
            </button>
          )}
          {!isAuthExpired && onSave && (
            <button
              type="button"
              onClick={onSave}
              className="inline-flex min-h-[30px] items-center whitespace-nowrap rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:hover:bg-white/10"
            >
              Coba Simpan Lagi
            </button>
          )}
        </div>
      </div>
    );
  }

  return null;
}

function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#aaaaaa] bg-white px-3 py-1 text-xs font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
      title="Cetak laporan A4 lengkap atau simpan sebagai PDF"
    >
      <Printer className="h-3.5 w-3.5 text-[#767676] dark:text-[#aaaaaa]" strokeWidth={1.75} />
      <span>Cetak / Simpan PDF</span>
    </button>
  );
}

function WarningsBanner({ warnings }: { warnings?: string[] }) {
  if (!warnings || warnings.length === 0) return null;

  return (
    <div
      role="status"
      aria-label="Peringatan Kualitas Citra"
      className="flex items-start gap-2.5 rounded-[2px] border border-[#9a6700]/55 bg-[#f7f7f7] px-4 py-2.5 text-xs text-[#1e2124] dark:border-[#d99b26]/55 dark:bg-[#25292e] dark:text-white"
    >
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0 text-[#9a6700] dark:text-[#e8ad38]"
        strokeWidth={1.75}
      />
      <div className="space-y-0.5 leading-relaxed">
        <div className="font-semibold">Catatan Kualitas Citra</div>
        {warnings.map((warning, idx) => (
          <p key={idx} className="text-[#767676] dark:text-[#aaaaaa]">
            {warning}
          </p>
        ))}
      </div>
    </div>
  );
}

function SegmentedResultTabs({
  activeTab,
  onChangeTab,
}: {
  activeTab: ResultTab;
  onChangeTab: (tab: ResultTab) => void;
}) {
  const tabs: { id: ResultTab; index: string; label: string; shortLabel: string; icon: typeof ScanEye }[] = [
    {
      id: 'visual',
      index: '/0.1',
      label: 'Audit Visual Grad-CAM',
      shortLabel: 'Grad-CAM',
      icon: ScanEye,
    },
    {
      id: 'metrics',
      index: '/0.2',
      label: 'Probabilitas & Trade-Off',
      shortLabel: 'Probabilitas',
      icon: BarChart3,
    },
    {
      id: 'full',
      index: '/0.3',
      label: 'Laporan Lengkap',
      shortLabel: 'Lengkap',
      icon: FileText,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Navigasi Tampilan Hasil Analisis"
      className="grid grid-cols-3 gap-1 border-b border-[#d4d4d4] bg-[#eeeeee] p-1.5 dark:border-white/15 dark:bg-[#14171a]"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChangeTab(tab.id)}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] px-2.5 py-1.5 text-xs font-medium transition-colors lg:min-h-[34px] ${
              isActive
                ? 'border border-[#aaaaaa] bg-white text-[#1e2124] dark:border-white/30 dark:bg-[#25292e] dark:text-white'
                : 'text-[#767676] hover:text-[#1e2124] dark:text-[#aaaaaa] dark:hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span className="hidden sm:inline">{tab.label}</span>
            <span className="sm:hidden">{tab.shortLabel}</span>
            <span className="hidden font-mono text-[10px] text-[#aaaaaa] dark:text-[#767676] md:inline">
              {tab.index}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ResultsSkeleton({ mode }: { mode: AnalysisMode }) {
  return (
    <div
      className="divide-y divide-[#d4d4d4] overflow-hidden rounded-[2px] border border-[#d4d4d4] bg-white dark:divide-white/15 dark:border-white/15 dark:bg-[#181a1e]"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="flex items-center gap-3 px-5 py-3">
        <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
        <div className="text-xs font-medium text-[#1e2124] dark:text-white">
          {mode === 'compare'
            ? 'Menjalankan inferensi 3 model (VGG-16, ResNet-50, MobileNetV2) dan memetakan Grad-CAM...'
            : 'Menjalankan inferensi dan memetakan Grad-CAM...'}
        </div>
      </div>

      <div className="p-5">
        <div className="flex items-center justify-between border-b border-[#e5e5e5] pb-4 dark:border-white/15">
          <div className="space-y-2">
            <div className="h-3 w-28 animate-pulse rounded-[2px] bg-[#e5e5e5] dark:bg-white/10" />
            <div className="h-8 w-36 animate-pulse rounded-[2px] bg-[#e5e5e5] dark:bg-white/10" />
          </div>
          <div className="space-y-2 text-right">
            <div className="ml-auto h-3 w-32 animate-pulse rounded-[2px] bg-[#f0f0f0] dark:bg-white/10" />
            <div className="ml-auto h-8 w-24 animate-pulse rounded-[2px] bg-[#e5e5e5] dark:bg-white/10" />
          </div>
        </div>
        <div className="mt-4 space-y-2">
          <div className="h-4 w-64 animate-pulse rounded-[2px] bg-[#e5e5e5] dark:bg-white/10" />
          <div className="h-3 w-full animate-pulse rounded-[2px] bg-[#f0f0f0] dark:bg-white/5" />
          <div className="h-3 w-5/6 animate-pulse rounded-[2px] bg-[#f0f0f0] dark:bg-white/5" />
        </div>
      </div>

      <div className="p-5">
        <div className="overflow-hidden rounded-[2px] border border-white/15 bg-[#0d0f11]">
          <div className="h-10 border-b border-white/15 bg-[#14171a]" />
          <div className="mx-auto max-w-[420px] p-4">
            <div className="aspect-square w-full animate-pulse rounded-[4px] bg-white/5" />
          </div>
          <div className="h-12 border-t border-white/15 bg-[#14171a]" />
        </div>
      </div>
    </div>
  );
}

function EmptyWorkflowState() {
  const steps = [
    {
      index: '/0.1',
      title: 'Unggah Citra CXR',
      desc: 'Pilih satu atau banyak radiografi dada digital frontal (AP/PA) grayscale berformat PNG atau JPG.',
    },
    {
      index: '/0.2',
      title: 'Inferensi & Simpan Drive',
      desc: 'Klasifikasi 3 kelas secara satuan maupun antrian berurutan, lalu simpan ke folder Google Drive pilihan Anda.',
    },
    {
      index: '/0.3',
      title: 'Audit Grad-CAM Interaktif',
      desc: 'Gunakan tirai geser, kecerahan, kontras, fokus area panas, zoom presisi, serta cetak laporan PDF A4.',
    },
  ];

  return (
    <section className="flex flex-1 flex-col rounded-[2px] border border-[#d4d4d4] bg-white dark:border-white/15 dark:bg-[#1e2124]">
      <div className="border-b border-[#aaaaaa] px-6 py-5 dark:border-white/25">
        <div className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
          <span className="caption-mono text-[10px] uppercase text-[#1e2124] dark:text-white">
            WORKSTATION PENAPISAN RADIOLOGI TORAKS
          </span>
        </div>
        <h2 className="mt-3 text-2xl font-normal leading-[1.08] tracking-[-0.03em] text-[#aaaaaa] sm:text-3xl">
          Alur Penapisan Citra &amp; Audit Grad-CAM.
        </h2>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa] sm:text-sm">
          Unggah citra radiografi toraks pada panel kiri, atau buka halaman{' '}
          <strong className="font-semibold text-[#1e2124] dark:text-white">
            Riwayat &amp; Dataset
          </strong>{' '}
          untuk menginspeksi citra asli dari 661 dataset uji bawaan maupun arsip Google Drive Anda.
        </p>
      </div>

      {/* Palantir Editorial Decimal-Indexed Steps */}
      <div className="divide-y divide-[#d4d4d4] px-6 dark:divide-white/15">
        {steps.map((step) => (
          <div
            key={step.index}
            className="grid grid-cols-[1fr_auto] items-baseline gap-4 py-4"
          >
            <div>
              <h3 className="text-sm font-semibold text-[#1e2124] dark:text-white">{step.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa]">
                {step.desc}
              </p>
            </div>
            <span className="font-mono tabular-nums text-sm text-[#1e2124] dark:text-white">
              {step.index}
            </span>
          </div>
        ))}
      </div>

      {/* Arsitektur CNN Terpasang & Panduan Validasi/Grad-CAM */}
      <div className="flex flex-1 flex-col justify-between border-t border-[#d4d4d4] dark:border-white/15">
        <div>
          <div className="flex items-center justify-between gap-2 px-6 py-3">
            <span className="caption-mono inline-flex items-center gap-1.5 text-[10px] uppercase text-[#1e2124] dark:text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
              <span>ARSITEKTUR CNN TERPASANG</span>
            </span>
            <span className="caption-mono text-[10px] uppercase text-[#767676] dark:text-[#aaaaaa]">
              3 MODEL · ONNX RUNTIME
            </span>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[#d4d4d4] border-t border-[#d4d4d4] dark:divide-white/15 dark:border-white/15 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {MODEL_SELECT_ORDER.map((spec) => (
              <div key={spec.key} className="px-6 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#1e2124] dark:text-white">
                    {spec.displayName}
                  </span>
                  {spec.isDefault && (
                    <span className="caption-mono inline-flex items-center gap-1 text-[10px] font-medium text-[#2b5945] dark:text-[#5eb88e]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
                      <span>Default</span>
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-[11px] text-[#767676] dark:text-[#aaaaaa]">
                  {spec.paradigm}
                </div>
                <div className="mt-1.5 font-mono text-[10px] text-[#1e2124] dark:text-white">
                  {spec.targetLayer}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-auto grid grid-cols-1 divide-y divide-[#d4d4d4] border-t border-[#d4d4d4] dark:divide-white/15 dark:border-white/15 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="px-6 py-3.5">
            <div className="caption-mono text-[10px] uppercase text-[#1e2124] dark:text-white">
              PRA-VALIDASI RADIOGRAFI
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#767676] dark:text-[#aaaaaa]">
              Gunakan citra toraks frontal (AP/PA) grayscale berformat PNG atau JPG (maks. 15 MB per
              berkas). Foto berwarna non-radiografi akan ditolak otomatis.
            </p>
          </div>

          <div className="px-6 py-3.5">
            <div className="caption-mono text-[10px] uppercase text-[#1e2124] dark:text-white">
              PANDUAN AUDIT VISUAL
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#767676] dark:text-[#aaaaaa]">
              Spektrum biru ke merah menunjukkan intensitas kontribusi area parenkim paru terhadap
              prediksi kelas, bukan batas segmentasi anatomi lesi.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#d4d4d4] bg-[#f7f7f7] px-6 py-3 text-[11px] text-[#767676] dark:border-white/15 dark:bg-[#181a1e] dark:text-[#aaaaaa]">
        <span className="caption-mono text-[10px] uppercase">STANDAR INFERENSI TERPASANG</span>
        <div className="caption-mono flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#1e2124] dark:text-white">
          <span className="whitespace-nowrap">224 × 224 RGB</span>
          <span className="text-[#aaaaaa] dark:text-[#767676]">·</span>
          <span className="whitespace-nowrap">NORMAL / PNEUMONIA / TB</span>
          <span className="text-[#aaaaaa] dark:text-[#767676]">·</span>
          <span className="whitespace-nowrap">GRAD-CAM JET</span>
        </div>
      </div>
    </section>
  );
}

function PrimarySummaryHeader({
  data,
  caseCode,
  isReconstructingGradCAM,
  canSaveToDrive,
  driveSaveStatus,
  driveSaveError,
  driveSaveAuthExpired,
  onSaveToDrive,
  onRenewAndSaveToDrive,
}: {
  data: PredictResponse;
  caseCode: string;
  isReconstructingGradCAM?: boolean;
  canSaveToDrive: boolean;
  driveSaveStatus: DriveSaveStatus;
  driveSaveError: string | null;
  driveSaveAuthExpired: boolean;
  onSaveToDrive?: () => void;
  onRenewAndSaveToDrive?: () => void;
}) {
  if (data.mode === 'single' && data.result) {
    const result = data.result;

    return (
      <section className="bg-[#f7f7f7] p-5 dark:bg-[#181a1e]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="caption-mono flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#1e2124] dark:text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
              <span>RINGKASAN HASIL ANALISIS</span>
            </span>
            {caseCode && (
              <span className="whitespace-nowrap rounded-[2px] border border-[#aaaaaa]/80 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#1e2124] dark:border-white/25 dark:bg-[#25292e] dark:text-white">
                {caseCode}
              </span>
            )}
            <span className="whitespace-nowrap rounded-[2px] border border-[#d4d4d4] bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#767676] dark:border-white/20 dark:bg-[#25292e] dark:text-[#aaaaaa]">
              {result.model_name}
            </span>
            {isReconstructingGradCAM && (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#aaaaaa] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1e2124] dark:border-white/25 dark:bg-[#25292e] dark:text-white">
                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                <span>Merekonstruksi Grad-CAM...</span>
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DriveSaveActions
              status={driveSaveStatus}
              canSave={canSaveToDrive}
              onSave={onSaveToDrive}
            />
            <PrintButton />
          </div>
        </div>

        <DriveStatusSubNotice
          status={driveSaveStatus}
          errorText={driveSaveError}
          isAuthExpired={driveSaveAuthExpired}
          onSave={onSaveToDrive}
          onRenewAndSave={onRenewAndSaveToDrive}
        />

        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#d4d4d4] pb-3.5 dark:border-white/15">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#767676] dark:text-[#aaaaaa]">
              Status Indikasi Citra
            </div>
            <ClassBadge cxrClass={result.predicted_class} size="md" />
          </div>

          <div className="text-left sm:text-right">
            <div className="text-xs font-medium text-[#767676] dark:text-[#aaaaaa]">
              Tingkat Keyakinan Utama
            </div>
            <div className="mt-0.5 whitespace-nowrap font-mono tabular-nums text-3xl font-normal tracking-[-0.03em] text-[#1e2124] dark:text-white">
              {formatDecimalId(result.confidence, 2)}%
            </div>
          </div>
        </div>

        <div className="mt-3.5 space-y-2.5">
          <div>
            <h3 className="text-sm font-semibold text-[#1e2124] dark:text-white">
              {result.layman_summary.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa] sm:text-[13px]">
              {result.layman_summary.explanation} {result.layman_summary.confidence_note}
            </p>
          </div>

          <div className="flex items-start gap-2 border-t border-[#d4d4d4] pt-2.5 text-xs leading-relaxed text-[#1e2124] dark:border-white/15 dark:text-white">
            <Stethoscope
              className="mt-0.5 h-4 w-4 shrink-0 text-[#2b5945] dark:text-[#5eb88e]"
              strokeWidth={1.75}
            />
            <p>
              <span className="font-semibold">Saran Langkah Lanjut: </span>
              <span className="text-[#767676] dark:text-[#aaaaaa]">
                {result.layman_summary.next_step}
              </span>
            </p>
          </div>
        </div>
      </section>
    );
  }

  const consensus = data.consensus;
  if (!consensus) return null;

  return (
    <section className="bg-[#f7f7f7] p-5 dark:bg-[#181a1e]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="caption-mono flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#1e2124] dark:text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
            <span>RINGKASAN &amp; KONSENSUS 3 MODEL</span>
          </span>
          {caseCode && (
            <span className="whitespace-nowrap rounded-[2px] border border-[#aaaaaa]/80 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#1e2124] dark:border-white/25 dark:bg-[#25292e] dark:text-white">
              {caseCode}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border px-2 py-0.5 text-[11px] font-semibold ${
              consensus.is_unanimous
                ? 'border-[#2b5945]/50 bg-white text-[#1e2124] dark:border-[#4c9674]/60 dark:bg-[#25292e] dark:text-white'
                : consensus.status === 'majority'
                  ? 'border-[#9a6700]/50 bg-white text-[#1e2124] dark:border-[#d99b26]/60 dark:bg-[#25292e] dark:text-white'
                  : 'border-[#ff4136]/60 bg-white text-[#ff4136] dark:bg-[#25292e] dark:text-[#ff5c52]'
            }`}
          >
            {consensus.is_unanimous ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[#2b5945] dark:text-[#5eb88e]" strokeWidth={1.75} />
            ) : (
              <AlertTriangle
                className={`h-3.5 w-3.5 ${
                  consensus.status === 'majority'
                    ? 'text-[#9a6700] dark:text-[#e8ad38]'
                    : 'text-[#ff4136]'
                }`}
                strokeWidth={1.75}
              />
            )}
            <span>
              {consensus.is_unanimous
                ? `Konsensus Penuh (${consensus.agreement_count}/${consensus.total_models})`
                : consensus.status === 'majority'
                  ? `Mayoritas (${consensus.agreement_count}/${consensus.total_models})`
                  : 'Prediksi Berbeda (0/3)'}
            </span>
          </span>
          {isReconstructingGradCAM && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#aaaaaa] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1e2124] dark:border-white/25 dark:bg-[#25292e] dark:text-white">
              <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
              <span>Merekonstruksi Grad-CAM...</span>
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DriveSaveActions
            status={driveSaveStatus}
            canSave={canSaveToDrive}
            onSave={onSaveToDrive}
          />
          <PrintButton />
        </div>
      </div>

      <DriveStatusSubNotice
        status={driveSaveStatus}
        errorText={driveSaveError}
        isAuthExpired={driveSaveAuthExpired}
        onSave={onSaveToDrive}
        onRenewAndSave={onRenewAndSaveToDrive}
      />

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#d4d4d4] pb-3.5 dark:border-white/15">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[#767676] dark:text-[#aaaaaa]">
            Hasil Konsensus 3 Arsitektur
          </div>
          {consensus.agreed_class ? (
            <ClassBadge cxrClass={consensus.agreed_class} size="md" />
          ) : (
            <span className="inline-flex items-center rounded-[2px] border border-[#ff4136]/60 bg-white px-3 py-1 text-sm font-semibold text-[#ff4136] dark:bg-[#25292e] dark:text-[#ff5c52]">
              Tidak Konklusif (Berbeda Antar-Model)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs">
          <div>
            <div className="text-[11px] text-[#767676] dark:text-[#aaaaaa]">Model Tercepat</div>
            <div className="mt-0.5 whitespace-nowrap font-semibold text-[#1e2124] dark:text-white">
              {consensus.fastest_model.model_name}{' '}
              <span className="font-mono tabular-nums text-[#2b5945] dark:text-[#5eb88e]">
                ({formatDecimalId(consensus.fastest_model.latency_ms, 2)} ms)
              </span>
            </div>
          </div>
          <div className="hidden h-7 w-px bg-[#d4d4d4] dark:bg-white/15 sm:block" />
          <div>
            <div className="text-[11px] text-[#767676] dark:text-[#aaaaaa]">
              Keyakinan Tertinggi
            </div>
            <div className="mt-0.5 whitespace-nowrap font-semibold text-[#1e2124] dark:text-white">
              {consensus.highest_confidence_model.model_name}{' '}
              <span className="font-mono tabular-nums">
                ({formatDecimalId(consensus.highest_confidence_model.confidence, 2)}%)
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3.5 space-y-2.5">
        <div>
          <h3 className="text-sm font-semibold text-[#1e2124] dark:text-white">
            {consensus.layman_summary.title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa] sm:text-[13px]">
            {consensus.summary} {consensus.layman_summary.explanation}
          </p>
        </div>
        <div className="flex items-start gap-2 border-t border-[#d4d4d4] pt-2.5 text-xs leading-relaxed text-[#1e2124] dark:border-white/15 dark:text-white">
          <Stethoscope
            className="mt-0.5 h-4 w-4 shrink-0 text-[#2b5945] dark:text-[#5eb88e]"
            strokeWidth={1.75}
          />
          <p>
            <span className="font-semibold">Saran Langkah Lanjut: </span>
            <span className="text-[#767676] dark:text-[#aaaaaa]">
              {consensus.layman_summary.next_step}
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}

function TechnicalMetricsSection({
  data,
  animationKey,
}: {
  data: PredictResponse;
  animationKey: string;
}) {
  if (data.mode === 'single' && data.result) {
    const result: ModelPrediction = data.result;
    return (
      <section className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <span className="caption-mono flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#1e2124] dark:text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
            <span>PROBABILITAS SOFTMAX &amp; METRIK EFISIENSI</span>
          </span>
          <span className="caption-mono whitespace-nowrap text-[10px] uppercase text-[#767676] dark:text-[#aaaaaa]">
            {result.paradigm} · DEVICE {data.device.toUpperCase()}
          </span>
        </div>

        <div className="mb-5">
          <ProbabilityBars
            probabilities={result.probabilities}
            predictedClass={result.predicted_class}
            animationKey={animationKey}
          />
        </div>

        <div className="grid grid-cols-2 divide-y divide-[#d4d4d4] border-t border-[#d4d4d4] pt-1 dark:divide-white/15 dark:border-white/15 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="py-3 sm:pr-4">
            <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-[#767676] dark:text-[#aaaaaa]">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#2b5945] dark:text-[#5eb88e]" strokeWidth={1.75} />
              <span>Latensi Inferensi</span>
            </div>
            <div className="mt-1 whitespace-nowrap font-mono tabular-nums text-base font-semibold text-[#1e2124] dark:text-white">
              {formatDecimalId(result.latency_ms, 2)} ms
            </div>
          </div>

          <div className="py-3 sm:px-4">
            <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-[#767676] dark:text-[#aaaaaa]">
              <Cpu className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Jumlah Parameter</span>
            </div>
            <div className="mt-1 whitespace-nowrap font-mono tabular-nums text-base font-semibold text-[#1e2124] dark:text-white">
              {formatDecimalId(result.num_parameters_millions, 2)} Juta
            </div>
            <div className="whitespace-nowrap font-mono tabular-nums text-[10px] text-[#767676] dark:text-[#aaaaaa]">
              {result.num_parameters.toLocaleString('id-ID')}
            </div>
          </div>

          <div className="py-3 sm:px-4">
            <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-[#767676] dark:text-[#aaaaaa]">
              <HardDrive className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Ukuran Bobot</span>
            </div>
            <div className="mt-1 whitespace-nowrap font-mono tabular-nums text-base font-semibold text-[#1e2124] dark:text-white">
              {formatDecimalId(result.model_size_mb, 2)} MB
            </div>
          </div>

          <div className="py-3 sm:pl-4">
            <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-[#767676] dark:text-[#aaaaaa]">
              <Layers className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Target Layer</span>
            </div>
            <div
              className="mt-1.5 truncate font-mono text-xs font-semibold text-[#1e2124] dark:text-white"
              title={result.target_layer}
            >
              {result.target_layer}
            </div>
          </div>
        </div>
      </section>
    );
  }

  const results = data.results;
  return (
    <section className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="caption-mono flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#1e2124] dark:text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
          <span>PROBABILITAS SOFTMAX &amp; TRADE-OFF 3 MODEL</span>
        </span>
        <span className="caption-mono whitespace-nowrap text-[10px] uppercase text-[#767676] dark:text-[#aaaaaa]">
          DEVICE: {data.device.toUpperCase()}
        </span>
      </div>

      <TradeOffPanel results={results} />

      <div className="overflow-x-auto rounded-[2px] border border-[#d4d4d4] dark:border-white/15">
        <table className="w-full min-w-[660px] border-collapse text-left text-xs">
          <thead className="border-b border-[#aaaaaa] bg-[#f7f7f7] text-[10px] font-semibold uppercase tracking-wide text-[#767676] dark:border-white/25 dark:bg-[#181a1e] dark:text-[#aaaaaa]">
            <tr>
              <th className="whitespace-nowrap px-3 py-2.5">Arsitektur</th>
              <th className="whitespace-nowrap px-3 py-2.5">Prediksi</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right">Normal</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right">Pneumonia</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right">TB</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right">Latensi</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right">Parameter</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right">Bobot</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5e5e5] bg-white dark:divide-white/10 dark:bg-[#1e2124]">
            {results.map((item) => (
              <tr
                key={item.model_key}
                className="transition-colors hover:bg-[#f7f7f7] dark:hover:bg-[#25292e]"
              >
                <td className="px-3 py-2.5">
                  <div className="whitespace-nowrap font-semibold text-[#1e2124] dark:text-white">
                    {item.model_name}
                  </div>
                  <div className="whitespace-nowrap text-[11px] text-[#767676] dark:text-[#aaaaaa]">
                    {item.paradigm}
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  <ClassBadge cxrClass={item.predicted_class} size="sm" />
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#1e2124] dark:text-white">
                  {formatDecimalId(item.probabilities.Normal, 2)}%
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#1e2124] dark:text-white">
                  {formatDecimalId(item.probabilities.Pneumonia, 2)}%
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#1e2124] dark:text-white">
                  {formatDecimalId(item.probabilities.Tuberkulosis, 2)}%
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#2b5945] dark:text-[#5eb88e]">
                  {formatDecimalId(item.latency_ms, 2)} ms
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#1e2124] dark:text-white">
                  {formatDecimalId(item.num_parameters_millions, 2)}M
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#1e2124] dark:text-white">
                  {formatDecimalId(item.model_size_mb, 2)} MB
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid grid-cols-1 divide-y divide-[#d4d4d4] border-t border-[#d4d4d4] pt-1 dark:divide-white/15 dark:border-white/15 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
        {results.map((item, idx) => (
          <div
            key={item.model_key}
            className={`py-3.5 ${idx === 0 ? 'lg:pr-4' : idx === 1 ? 'lg:px-4' : 'lg:pl-4'}`}
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-[#1e2124] dark:text-white">
                {item.model_name}
              </span>
              <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-[11px] font-medium text-[#2b5945] dark:text-[#5eb88e]">
                {formatDecimalId(item.latency_ms, 2)} ms
              </span>
            </div>
            <ProbabilityBars
              probabilities={item.probabilities}
              predictedClass={item.predicted_class}
              animationKey={`${animationKey}-${item.model_key}`}
              compact
            />
          </div>
        ))}
      </div>
    </section>
  );
}

export function ResultsPanel({
  data,
  caseCode,
  previewUrl,
  isSubmitting,
  isReconstructingGradCAM = false,
  canSaveToDrive,
  mode,
  error,
  driveSaveStatus,
  driveSaveError,
  driveSaveAuthExpired,
  onSaveToDrive,
  onRenewAndSaveToDrive,
  onRetryInspect,
  imageNavigation,
}: ResultsPanelProps) {
  const [activeTab, setActiveTab] = useState<ResultTab>('visual');
  const [viewerSettings, setViewerSettings] = useState<ViewerDisplaySettings>(
    DEFAULT_VIEWER_SETTINGS
  );
  const [lightboxState, setLightboxState] = useState<{
    items: LightboxItem[];
    activeIndex: number | null;
  }>({ items: [], activeIndex: null });

  const dataIdentity = data
    ? `${data.mode}-${data.filename}-${data.results.map((r) => r.latency_ms).join('-')}`
    : '';
  const hasData = Boolean(data);

  useEffect(() => {
    if (!hasData) {
      setActiveTab('visual');
    }
  }, [hasData]);

  const handleOpenLightbox = (items: LightboxItem[], index: number) => {
    setLightboxState({ items, activeIndex: index });
  };

  if (isSubmitting && !data) {
    return (
      <div className="print:hidden">
        <ResultsSkeleton mode={mode} />
      </div>
    );
  }

  if (error && !data) {
    if (error.isValidation) {
      return (
        <section
          role="alert"
          className="print:hidden rounded-[2px] border border-[#9a6700]/65 bg-[#f7f7f7] p-5 text-[#1e2124] dark:border-[#d99b26]/65 dark:bg-[#25292e] dark:text-white"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-[#9a6700] dark:text-[#e8ad38]"
              strokeWidth={1.75}
            />
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold">
                Citra Tidak Memenuhi Kriteria Validasi Radiografi
              </h2>
              <p className="text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa]">
                {error.message}
              </p>
              <p className="pt-1 text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa]">
                Gunakan tombol <strong className="text-[#1e2124] dark:text-white">Hapus</strong> atau{' '}
                <strong className="text-[#1e2124] dark:text-white">Tambah Citra</strong> pada panel
                kiri untuk mengunggah citra rontgen dada (CXR) grayscale frontal (AP/PA) dalam
                format PNG atau JPG.
              </p>
            </div>
          </div>
        </section>
      );
    }

    return (
      <section
        role="alert"
        className="print:hidden rounded-[2px] border border-[#ff4136] bg-[#f7f7f7] p-5 text-sm text-[#1e2124] dark:bg-[#25292e] dark:text-white"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff4136]" strokeWidth={1.75} />
            <div>
              <h2 className="font-semibold text-[#ff4136]">Analisis Tidak Dapat Diproses</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa]">
                {error.message}
              </p>
            </div>
          </div>
          {onRetryInspect && (
            <button
              type="button"
              onClick={onRetryInspect}
              className="shrink-0 rounded-[4px] border border-[#aaaaaa] bg-white px-3 py-1.5 text-xs font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
            >
              Coba Ulang
            </button>
          )}
        </div>
      </section>
    );
  }

  if (!data) {
    return (
      <div className="print:hidden flex flex-1 flex-col">
        <EmptyWorkflowState />
      </div>
    );
  }

  const showVisual = activeTab === 'visual' || activeTab === 'full';
  const showMetrics = activeTab === 'metrics' || activeTab === 'full';
  const viewerModels = data.mode === 'single' && data.result ? [data.result] : data.results;
  const hasGradcamVisuals = Boolean(
    data.original_image_base64 &&
      viewerModels.length > 0 &&
      viewerModels.every((m) => Boolean(m.gradcam_heatmap_base64))
  );
  const metricsAnimKey = `${dataIdentity}-${activeTab}`;

  return (
    <div className="print:hidden">
      <div className="space-y-3">
        <WarningsBanner warnings={data.warnings} />

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#ff4136] bg-[#f7f7f7] px-4 py-2.5 text-xs text-[#1e2124] dark:bg-[#25292e] dark:text-white"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#ff4136]" strokeWidth={1.75} />
              <span>Rekonstruksi Grad-CAM gagal: {error.message}</span>
            </div>
            {onRetryInspect && (
              <button
                type="button"
                onClick={onRetryInspect}
                className="rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:hover:bg-white/10"
              >
                Coba Ulang
              </button>
            )}
          </div>
        )}

        <div className="divide-y divide-[#d4d4d4] overflow-hidden rounded-[2px] border border-[#d4d4d4] bg-white dark:divide-white/15 dark:border-white/15 dark:bg-[#1e2124]">
          <PrimarySummaryHeader
            data={data}
            caseCode={caseCode}
            isReconstructingGradCAM={isReconstructingGradCAM}
            canSaveToDrive={canSaveToDrive}
            driveSaveStatus={driveSaveStatus}
            driveSaveError={driveSaveError}
            driveSaveAuthExpired={driveSaveAuthExpired}
            onSaveToDrive={onSaveToDrive}
            onRenewAndSaveToDrive={onRenewAndSaveToDrive}
          />

          <SegmentedResultTabs activeTab={activeTab} onChangeTab={setActiveTab} />

          {showVisual && (
            <section className="p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="caption-mono flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#1e2124] dark:text-white">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
                  <span>
                    {data.mode === 'compare'
                      ? 'AUDIT VISUAL GRAD-CAM · KOMPARASI 3 ARSITEKTUR'
                      : 'AUDIT VISUAL GRAD-CAM INTERAKTIF'}
                  </span>
                </span>
                <span className="caption-mono whitespace-nowrap text-[10px] uppercase text-[#767676] dark:text-[#aaaaaa]">
                  {data.mode === 'single' && data.result
                    ? `TARGET: ${data.result.target_layer}`
                    : 'MOBILENETV2 · RESNET-50 · VGG-16'}
                </span>
              </div>

              {hasGradcamVisuals ? (
                <RadiologyViewer
                  mode={data.mode}
                  originalImageBase64={data.original_image_base64}
                  originalDimensions={data.original_dimensions}
                  models={viewerModels}
                  settings={viewerSettings}
                  onChangeSettings={setViewerSettings}
                  onOpenLightbox={handleOpenLightbox}
                  imageNavigation={imageNavigation}
                />
              ) : (
                <div className="overflow-hidden rounded-[2px] border border-white/15 bg-[#0d0f11]">
                  <div className="flex items-center justify-between border-b border-white/15 bg-[#14171a] px-3.5 py-2 text-xs text-white">
                    <div className="flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5eb88e]" strokeWidth={1.75} />
                      <span>
                        {isReconstructingGradCAM
                          ? 'Merekonstruksi peta aktivasi Grad-CAM dari citra asli...'
                          : 'Peta Grad-CAM belum dimuat. Klik Jalankan Analisis atau Coba Ulang.'}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-[#aaaaaa]">224×224 RGB</span>
                  </div>
                  <div className="flex min-h-[280px] flex-col items-center justify-center p-6">
                    {previewUrl ? (
                      <div className="relative aspect-square w-full max-w-[260px] overflow-hidden rounded-[4px] border border-white/15">
                        <img
                          src={previewUrl}
                          alt="Citra CXR asli"
                          className="h-full w-full object-contain opacity-80"
                        />
                        {isReconstructingGradCAM && (
                          <div className="absolute inset-x-0 bottom-0 bg-[#14171a]/90 px-3 py-1.5 text-center font-mono text-[10px] text-white">
                            Menghitung aktivasi layer konvolusi...
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="h-52 w-52 animate-pulse rounded-[4px] bg-white/5" />
                    )}
                    <p className="mt-3 text-center text-[11px] text-[#aaaaaa]">
                      Ringkasan hasil dan tab <strong className="text-white">Probabilitas &amp; Trade-Off</strong> sudah dapat langsung ditelaah sementara Grad-CAM diproses.
                    </p>
                  </div>
                </div>
              )}
            </section>
          )}

          {showMetrics && <TechnicalMetricsSection data={data} animationKey={metricsAnimKey} />}
        </div>
      </div>

      <GradCAMLightbox
        items={lightboxState.items}
        activeIndex={lightboxState.activeIndex}
        settings={viewerSettings}
        onChangeSettings={setViewerSettings}
        onSelectIndex={(idx) =>
          setLightboxState((prev) => ({ ...prev, activeIndex: idx }))
        }
        onClose={() => setLightboxState((prev) => ({ ...prev, activeIndex: null }))}
      />
    </div>
  );
}
