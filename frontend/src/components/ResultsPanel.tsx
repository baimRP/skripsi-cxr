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
  Upload,
} from 'lucide-react';
import {
  CLASS_ORDER,
  CLASS_STYLE_MAP,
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
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border font-semibold ${style.bg} ${style.text} ${style.border} ${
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
                    ? 'font-semibold text-[#0F172A] dark:text-[#F1F5F9]'
                    : 'font-normal text-[#475569] dark:text-[#94A3B8]'
                }
              >
                {cls}
                {isPredicted && (
                  <span className="ml-1.5 text-[11px] font-medium text-[#0D9488] dark:text-teal-300">
                    (Prediksi)
                  </span>
                )}
              </span>
              <span
                className={`whitespace-nowrap font-mono tabular-nums ${
                  isPredicted
                    ? 'font-semibold text-[#0F172A] dark:text-[#F1F5F9]'
                    : 'text-[#475569] dark:text-[#94A3B8]'
                }`}
              >
                {formatDecimalId(pct, 2)}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-500 ease-out ${
                  isPredicted ? style.barColor : 'bg-slate-400 dark:bg-slate-600'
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
        className="inline-flex min-h-[34px] cursor-not-allowed items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0D9488]/80 px-3 py-1 text-xs font-medium text-white"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
        <span>Menyimpan ke Drive...</span>
      </button>
    );
  }

  if (status === 'saved') {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <span className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#065F46] dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
          <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Tersimpan di Google Drive</span>
        </span>
        <Link
          to="/riwayat"
          className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0D9488] transition-colors hover:border-[#0D9488] hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-teal-300 dark:hover:border-teal-400 dark:hover:bg-slate-800/80"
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
        <span className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-medium text-[#065F46] dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
          <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Sudah Ada di Google Drive</span>
        </span>
        <Link
          to="/riwayat"
          className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0D9488] transition-colors hover:border-[#0D9488] hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-teal-300 dark:hover:border-teal-400 dark:hover:bg-slate-800/80"
        >
          <span>Riwayat</span>
          <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
        </Link>
        {onSave && (
          <button
            type="button"
            disabled={!canSave}
            onClick={onSave}
            className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#0D9488] hover:bg-[#F8FAFC] hover:text-[#0D9488] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-teal-400 dark:hover:bg-slate-800/80 dark:hover:text-teal-300"
            title="Simpan hasil inspeksi ini sebagai entri baru di Google Drive"
          >
            <CopyPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Simpan sebagai Entri Baru</span>
          </button>
        )}
      </div>
    );
  }

  // 'unsaved' or 'error'
  return (
    <button
      type="button"
      disabled={!canSave || !onSave}
      onClick={onSave}
      className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0D9488] px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-[#0F766E] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-400 dark:disabled:bg-slate-700 dark:disabled:text-slate-400"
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
      <div className="mb-3 flex items-center gap-1.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
        <CloudUpload className="h-3.5 w-3.5 shrink-0 text-[#0D9488] dark:text-teal-400" strokeWidth={1.75} />
        <span>
          Hasil ini belum diarsipkan ke Google Drive. Anda dapat melengkapi Kode Kasus atau Catatan
          Klinis terlebih dahulu, lalu tekan <strong>Simpan ke Google Drive</strong>.
        </span>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div
        role="alert"
        className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E] dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200"
      >
        <div className="flex items-start gap-2">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>
            {errorText || 'Gagal menyimpan hasil analisis ke Google Drive.'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {isAuthExpired && onRenewAndSave && (
            <button
              type="button"
              onClick={onRenewAndSave}
              className="inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F4C81] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#0B3A63]"
            >
              <KeyRound className="h-3 w-3" strokeWidth={1.75} />
              <span>Perbarui Sesi Google</span>
            </button>
          )}
          {!isAuthExpired && onSave && (
            <button
              type="button"
              onClick={onSave}
              className="inline-flex min-h-[30px] items-center whitespace-nowrap rounded-md border border-current/30 bg-white/80 px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-white dark:bg-black/25 dark:hover:bg-black/45"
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
      className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
      title="Cetak laporan A4 lengkap atau simpan sebagai PDF"
    >
      <Printer className="h-3.5 w-3.5 text-[#0F4C81] dark:text-teal-400" strokeWidth={1.75} />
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
      className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs text-[#92400E] dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300"
    >
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706] dark:text-amber-400"
        strokeWidth={1.75}
      />
      <div className="space-y-0.5 leading-relaxed">
        <div className="font-semibold">Catatan Kualitas Citra</div>
        {warnings.map((warning, idx) => (
          <p key={idx}>{warning}</p>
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
  const tabs: { id: ResultTab; label: string; shortLabel: string; icon: typeof ScanEye }[] = [
    {
      id: 'visual',
      label: 'Audit Visual Grad-CAM',
      shortLabel: 'Grad-CAM',
      icon: ScanEye,
    },
    {
      id: 'metrics',
      label: 'Probabilitas & Trade-Off',
      shortLabel: 'Probabilitas',
      icon: BarChart3,
    },
    {
      id: 'full',
      label: 'Laporan Lengkap',
      shortLabel: 'Lengkap',
      icon: FileText,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Navigasi Tampilan Hasil Analisis"
      className="grid grid-cols-3 gap-1 border-b border-slate-200/80 bg-[#F8FAFC] p-1.5 dark:border-[#1E293B] dark:bg-[#070B14]"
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
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-200 lg:min-h-[34px] ${
              isActive
                ? 'bg-white text-[#0D9488] shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-[#0D9488]/30 dark:bg-[#0F172A] dark:text-teal-300 dark:ring-teal-500/35'
                : 'text-[#475569] hover:bg-white/60 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-slate-800/60 dark:hover:text-[#F1F5F9]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span className="hidden sm:inline">{tab.label}</span>
            <span className="sm:hidden">{tab.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

function ResultsSkeleton({ mode }: { mode: AnalysisMode }) {
  return (
    <div
      className="divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:divide-[#1E293B] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="flex items-center gap-3 px-5 py-3">
        <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-[#0D9488]" />
        <div className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9]">
          {mode === 'compare'
            ? 'Menjalankan inferensi 3 model (VGG-16, ResNet-50, MobileNetV2) dan memetakan Grad-CAM...'
            : 'Menjalankan inferensi dan memetakan Grad-CAM...'}
        </div>
      </div>

      <div className="p-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-[#1E293B]">
          <div className="space-y-2">
            <div className="h-3 w-28 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-8 w-36 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="space-y-2 text-right">
            <div className="ml-auto h-3 w-32 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
            <div className="ml-auto h-8 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
        <div className="mt-4 space-y-2">
          <div className="h-4 w-64 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800/80" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-slate-100 dark:bg-slate-800/80" />
        </div>
      </div>

      <div className="p-5">
        <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0B1120]">
          <div className="h-10 border-b border-slate-800 bg-[#0F172A]" />
          <div className="mx-auto max-w-[420px] p-4">
            <div className="aspect-square w-full animate-pulse rounded-lg bg-slate-800/60" />
          </div>
          <div className="h-12 border-t border-slate-800 bg-[#0F172A]" />
        </div>
      </div>
    </div>
  );
}

function EmptyWorkflowState() {
  const steps = [
    {
      num: '01',
      icon: Upload,
      title: 'Unggah Citra CXR',
      desc: 'Pilih radiografi dada digital frontal (AP/PA) grayscale berformat PNG atau JPG.',
    },
    {
      num: '02',
      icon: Cpu,
      title: 'Inferensi & Simpan Drive',
      desc: 'Klasifikasi 3 kelas secara satuan maupun antrian banyak citra, lalu simpan manual ke folder Google Drive pilihan Anda.',
    },
    {
      num: '03',
      icon: ScanEye,
      title: 'Audit Grad-CAM Interaktif',
      desc: 'Atur kecerahan, kontras, fokus area panas, tirai geser, serta cetak laporan PDF A4.',
    },
  ];

  return (
    <section className="divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:divide-[#1E293B] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
      <div className="px-5 py-5 sm:px-6">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0D9488] dark:text-teal-400">
          Workstation Radiologi Siap Digunakan
        </span>
        <h2 className="mt-1 text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
          Alur Penapisan Citra Rontgen Dada &amp; Audit Grad-CAM
        </h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
          Unggah citra radiografi toraks pada panel kiri, atau buka halaman{' '}
          <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Riwayat &amp; Dataset
          </strong>{' '}
          untuk menginspeksi citra asli dari 661 dataset uji bawaan maupun arsip Google Drive Anda.
        </p>
      </div>

      <div className="grid grid-cols-1 divide-y divide-slate-200/80 dark:divide-[#1E293B] md:grid-cols-3 md:divide-x md:divide-y-0">
        {steps.map((step, index) => {
          const IconComponent = step.icon;
          return (
            <div key={step.num} className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/90 bg-[#F8FAFC] text-[#0F4C81] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-teal-400">
                  <IconComponent className="h-4 w-4" strokeWidth={1.75} />
                </div>
                <div className="flex items-center gap-1.5 font-mono tabular-nums text-xs font-semibold text-slate-400 dark:text-slate-500">
                  <span>{step.num}</span>
                  {index < steps.length - 1 && (
                    <ArrowRight className="hidden h-3.5 w-3.5 md:inline" strokeWidth={1.75} />
                  )}
                </div>
              </div>
              <h3 className="mt-3 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {step.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                {step.desc}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] px-5 py-2.5 text-[11px] text-[#475569] dark:bg-[#070B14] dark:text-[#94A3B8]">
        <span>Standar Inferensi Terpasang:</span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
          <span className="whitespace-nowrap">224 × 224 RGB</span>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <span className="whitespace-nowrap">Normal / Pneumonia / TB</span>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <span className="whitespace-nowrap">Grad-CAM JET</span>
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
    const semanticStyle = CLASS_STYLE_MAP[result.predicted_class];

    return (
      <section className={`border-l-4 ${semanticStyle.borderLeft} p-5`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
              Ringkasan Hasil Analisis
            </span>
            {caseCode && (
              <span className="whitespace-nowrap rounded border border-slate-200 bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] font-medium text-[#0F172A] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9]">
                {caseCode}
              </span>
            )}
            <span className="whitespace-nowrap rounded border border-[#0D9488]/30 bg-[#0D9488]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#0D9488] dark:text-teal-300">
              {result.model_name}
            </span>
            {isReconstructingGradCAM && (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#0D9488]/30 bg-[#0D9488]/10 px-2 py-0.5 text-[11px] font-medium text-[#0D9488] dark:text-teal-300">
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

        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-3.5 dark:border-[#1E293B]">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Status Indikasi Citra
            </div>
            <ClassBadge cxrClass={result.predicted_class} size="md" />
          </div>

          <div className="text-left sm:text-right">
            <div className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Tingkat Keyakinan Utama
            </div>
            <div className="mt-0.5 whitespace-nowrap font-mono tabular-nums text-3xl font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
              {formatDecimalId(result.confidence, 2)}%
            </div>
          </div>
        </div>

        <div className="mt-3.5 space-y-2.5">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {result.layman_summary.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8] sm:text-[13px]">
              {result.layman_summary.explanation} {result.layman_summary.confidence_note}
            </p>
          </div>

          <div className="flex items-start gap-2 border-t border-slate-200/70 pt-2.5 text-xs leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:text-[#F1F5F9]">
            <Stethoscope
              className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C81] dark:text-teal-400"
              strokeWidth={1.75}
            />
            <p>
              <span className="font-semibold">Saran Langkah Lanjut: </span>
              <span className="text-[#475569] dark:text-[#94A3B8]">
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

  const summaryBorderLeft = consensus.agreed_class
    ? CLASS_STYLE_MAP[consensus.agreed_class].borderLeft
    : 'border-l-[#DC2626] dark:border-l-rose-500';

  return (
    <section className={`border-l-4 ${summaryBorderLeft} p-5`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
            Ringkasan &amp; Konsensus 3 Model
          </span>
          {caseCode && (
            <span className="whitespace-nowrap rounded border border-slate-200 bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] font-medium text-[#0F172A] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9]">
              {caseCode}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
              consensus.is_unanimous
                ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                : consensus.status === 'majority'
                  ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300'
            }`}
          >
            {consensus.is_unanimous ? (
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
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
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#0D9488]/30 bg-[#0D9488]/10 px-2 py-0.5 text-[11px] font-medium text-[#0D9488] dark:text-teal-300">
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

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-3.5 dark:border-[#1E293B]">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
            Hasil Konsensus 3 Arsitektur
          </div>
          {consensus.agreed_class ? (
            <ClassBadge cxrClass={consensus.agreed_class} size="md" />
          ) : (
            <span className="inline-flex items-center rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-1 text-sm font-semibold text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
              Tidak Konklusif (Berbeda Antar-Model)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs">
          <div>
            <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">Model Tercepat</div>
            <div className="mt-0.5 whitespace-nowrap font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {consensus.fastest_model.model_name}{' '}
              <span className="font-mono tabular-nums text-[#0D9488] dark:text-teal-300">
                ({formatDecimalId(consensus.fastest_model.latency_ms, 2)} ms)
              </span>
            </div>
          </div>
          <div className="hidden h-7 w-px bg-slate-200 dark:bg-[#1E293B] sm:block" />
          <div>
            <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
              Keyakinan Tertinggi
            </div>
            <div className="mt-0.5 whitespace-nowrap font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {consensus.highest_confidence_model.model_name}{' '}
              <span className="font-mono tabular-nums text-[#0F4C81] dark:text-sky-300">
                ({formatDecimalId(consensus.highest_confidence_model.confidence, 2)}%)
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3.5 space-y-2.5">
        <div>
          <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {consensus.layman_summary.title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8] sm:text-[13px]">
            {consensus.summary} {consensus.layman_summary.explanation}
          </p>
        </div>
        <div className="flex items-start gap-2 border-t border-slate-200/70 pt-2.5 text-xs leading-relaxed text-[#0F172A] dark:border-[#1E293B] dark:text-[#F1F5F9]">
          <Stethoscope
            className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C81] dark:text-teal-400"
            strokeWidth={1.75}
          />
          <p>
            <span className="font-semibold">Saran Langkah Lanjut: </span>
            <span className="text-[#475569] dark:text-[#94A3B8]">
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
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
            Probabilitas Softmax &amp; Metrik Efisiensi
          </span>
          <span className="whitespace-nowrap font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
            {result.paradigm} · Device {data.device.toUpperCase()}
          </span>
        </div>

        <div className="mb-5">
          <ProbabilityBars
            probabilities={result.probabilities}
            predictedClass={result.predicted_class}
            animationKey={animationKey}
          />
        </div>

        <div className="grid grid-cols-2 divide-y divide-slate-200/80 border-t border-slate-200/80 pt-1 dark:divide-[#1E293B] dark:border-[#1E293B] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="py-3 sm:pr-4">
            <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-[#475569] dark:text-[#94A3B8]">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#0D9488] dark:text-teal-400" strokeWidth={1.75} />
              <span>Latensi Inferensi</span>
            </div>
            <div className="mt-1 whitespace-nowrap font-mono tabular-nums text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {formatDecimalId(result.latency_ms, 2)} ms
            </div>
          </div>

          <div className="py-3 sm:px-4">
            <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-[#475569] dark:text-[#94A3B8]">
              <Cpu className="h-3.5 w-3.5 shrink-0 text-[#0F4C81] dark:text-teal-400" strokeWidth={1.75} />
              <span>Jumlah Parameter</span>
            </div>
            <div className="mt-1 whitespace-nowrap font-mono tabular-nums text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {formatDecimalId(result.num_parameters_millions, 2)} Juta
            </div>
            <div className="whitespace-nowrap font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#94A3B8]">
              {result.num_parameters.toLocaleString('id-ID')}
            </div>
          </div>

          <div className="py-3 sm:px-4">
            <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-[#475569] dark:text-[#94A3B8]">
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#0F4C81] dark:text-teal-400" strokeWidth={1.75} />
              <span>Ukuran Bobot</span>
            </div>
            <div className="mt-1 whitespace-nowrap font-mono tabular-nums text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {formatDecimalId(result.model_size_mb, 2)} MB
            </div>
          </div>

          <div className="py-3 sm:pl-4">
            <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-[#475569] dark:text-[#94A3B8]">
              <Layers className="h-3.5 w-3.5 shrink-0 text-[#0F4C81] dark:text-teal-400" strokeWidth={1.75} />
              <span>Target Layer</span>
            </div>
            <div
              className="mt-1.5 truncate font-mono text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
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
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
          Probabilitas Softmax &amp; Trade-Off Efisiensi 3 Model
        </span>
        <span className="whitespace-nowrap font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
          Device: {data.device.toUpperCase()}
        </span>
      </div>

      <TradeOffPanel results={results} />

      <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-[#1E293B]">
        <table className="w-full min-w-[660px] border-collapse text-left text-xs">
          <thead className="border-b border-slate-200/80 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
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
          <tbody className="divide-y divide-slate-200/80 bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
            {results.map((item) => (
              <tr
                key={item.model_key}
                className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40"
              >
                <td className="px-3 py-2.5">
                  <div className="whitespace-nowrap font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {item.model_name}
                  </div>
                  <div className="whitespace-nowrap text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    {item.paradigm}
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  <ClassBadge cxrClass={item.predicted_class} size="sm" />
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatDecimalId(item.probabilities.Normal, 2)}%
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatDecimalId(item.probabilities.Pneumonia, 2)}%
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatDecimalId(item.probabilities.Tuberkulosis, 2)}%
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0D9488] dark:text-teal-300">
                  {formatDecimalId(item.latency_ms, 2)} ms
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatDecimalId(item.num_parameters_millions, 2)}M
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatDecimalId(item.model_size_mb, 2)} MB
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid grid-cols-1 divide-y divide-slate-200/80 border-t border-slate-200/80 pt-1 dark:divide-[#1E293B] dark:border-[#1E293B] lg:grid-cols-3 lg:divide-x lg:divide-y-0">
        {results.map((item, idx) => (
          <div
            key={item.model_key}
            className={`py-3.5 ${idx === 0 ? 'lg:pr-4' : idx === 1 ? 'lg:px-4' : 'lg:pl-4'}`}
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {item.model_name}
              </span>
              <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-[11px] font-medium text-[#0D9488] dark:text-teal-300">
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

  useEffect(() => {
    if (dataIdentity) {
      setActiveTab('visual');
    }
  }, [dataIdentity]);

  const handleOpenLightbox = (items: LightboxItem[], index: number) => {
    setLightboxState({ items, activeIndex: index });
  };

  // Show full skeleton only when we have NO optimistic data yet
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
          className="print:hidden rounded-xl border border-[#FDE68A] border-l-4 border-l-[#D97706] bg-[#FFFBEB] p-5 text-[#92400E] shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-amber-800/70 dark:border-l-amber-500 dark:bg-amber-950/50 dark:text-amber-200 dark:shadow-none"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706] dark:text-amber-400"
              strokeWidth={1.75}
            />
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold">
                Citra Tidak Memenuhi Kriteria Validasi Radiografi
              </h2>
              <p className="text-xs leading-relaxed">{error.message}</p>
              <p className="pt-1 text-xs leading-relaxed opacity-85">
                Gunakan tombol <strong>Ganti Citra</strong> pada panel kiri untuk mengunggah
                citra rontgen dada (CXR) grayscale frontal (AP/PA) dalam format PNG atau JPG.
              </p>
            </div>
          </div>
        </section>
      );
    }

    return (
      <section
        role="alert"
        className="print:hidden rounded-xl border border-[#FECACA] border-l-4 border-l-[#DC2626] bg-[#FEF2F2] p-5 text-sm text-[#991B1B] shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-rose-800/70 dark:border-l-rose-500 dark:bg-rose-950/50 dark:text-rose-200 dark:shadow-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <div>
              <h2 className="font-semibold">Analisis Tidak Dapat Diproses</h2>
              <p className="mt-1 text-xs leading-relaxed">{error.message}</p>
            </div>
          </div>
          {onRetryInspect && (
            <button
              type="button"
              onClick={onRetryInspect}
              className="shrink-0 rounded-md border border-current/30 bg-white/80 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-white dark:bg-black/25 dark:hover:bg-black/45"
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
      <div className="print:hidden">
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
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>Rekonstruksi Grad-CAM gagal: {error.message}</span>
            </div>
            {onRetryInspect && (
              <button
                type="button"
                onClick={onRetryInspect}
                className="rounded-md border border-current/30 bg-white/80 px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-white dark:bg-black/25 dark:hover:bg-black/45"
              >
                Coba Ulang
              </button>
            )}
          </div>
        )}

        <div className="divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:divide-[#1E293B] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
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
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  {data.mode === 'compare'
                    ? 'Audit Visual Grad-CAM · Komparasi 3 Arsitektur'
                    : 'Audit Visual Grad-CAM Interaktif'}
                </span>
                <span className="whitespace-nowrap font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {data.mode === 'single' && data.result
                    ? `Target: ${data.result.target_layer}`
                    : 'MobileNetV2 · ResNet-50 · VGG-16'}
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
                />
              ) : (
                <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0B1120]">
                  <div className="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-3.5 py-2 text-xs text-slate-300">
                    <div className="flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-400" strokeWidth={1.75} />
                      <span>
                        {isReconstructingGradCAM
                          ? 'Merekonstruksi peta aktivasi Grad-CAM dari citra asli...'
                          : 'Peta Grad-CAM belum dimuat. Klik Jalankan Analisis atau Coba Ulang.'}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-400">224×224 RGB</span>
                  </div>
                  <div className="flex min-h-[280px] flex-col items-center justify-center p-6">
                    {previewUrl ? (
                      <div className="relative aspect-square w-full max-w-[260px] overflow-hidden rounded-lg border border-slate-800">
                        <img
                          src={previewUrl}
                          alt="Citra CXR asli"
                          className="h-full w-full object-contain opacity-80"
                        />
                        {isReconstructingGradCAM && (
                          <div className="absolute inset-x-0 bottom-0 bg-[#0F172A]/85 px-3 py-1.5 text-center font-mono text-[10px] text-teal-300">
                            Menghitung aktivasi layer konvolusi...
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="h-52 w-52 animate-pulse rounded-lg bg-slate-800/60" />
                    )}
                    <p className="mt-3 text-center text-[11px] text-slate-400">
                      Ringkasan hasil dan tab <strong className="text-slate-200">Probabilitas &amp; Trade-Off</strong> sudah dapat langsung ditelaah sementara Grad-CAM diproses.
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
