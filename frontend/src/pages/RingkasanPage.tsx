import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cpu,
  Database,
  FolderClock,
  HardDrive,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { fetchDefaultDataset } from '../api';
import { useAppLayoutContext } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { DriveAuthExpiredError, loadUserHistory } from '../lib/googleDrive';
import {
  CLASS_ORDER,
  CLASS_STYLE_MAP,
  formatDecimalId,
  MODEL_SELECT_ORDER,
  type CXRClass,
  type DefaultDatasetResponse,
  type DriveHistoryItem,
  type LightweightModelResult,
  type ModelKey,
} from '../types';

type DataSourceMode = 'default-dataset' | 'my-history';

type DetailModalState =
  | { type: 'class'; selectedClass: CXRClass }
  | { type: 'latency'; selectedModel: ModelKey }
  | null;

interface NormalizedStatsRecord {
  predictedClass: CXRClass | null;
  groundTruth: CXRClass | null;
  isUnanimous: boolean | null;
  modelsResult: LightweightModelResult[];
}

interface LatencySummaryStats {
  count: number;
  avgMs: number | null;
  minMs: number | null;
  medianMs: number | null;
  p95Ms: number | null;
  maxMs: number | null;
}

interface PerModelClassDetail {
  count: number;
  correctCount: number;
  labeledCount: number;
  avgConfidence: number | null;
}

function computeLatencySummary(values: number[]): LatencySummaryStats {
  if (values.length === 0) {
    return { count: 0, avgMs: null, minMs: null, medianMs: null, p95Ms: null, maxMs: null };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mid = Math.floor(sorted.length / 2);
  const medianMs =
    sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const p95Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return {
    count: sorted.length,
    avgMs: sum / sorted.length,
    minMs: sorted[0],
    medianMs,
    p95Ms: sorted[p95Index],
    maxMs: sorted[sorted.length - 1],
  };
}

export function RingkasanPage() {
  const { health } = useAppLayoutContext();
  const { accessToken, markTokenExpired } = useAuth();

  const [source, setSource] = useState<DataSourceMode>('default-dataset');
  const [defaultData, setDefaultData] = useState<DefaultDatasetResponse | null>(null);
  const [myHistory, setMyHistory] = useState<DriveHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detailModal, setDetailModal] = useState<DetailModalState>(null);

  const loadActiveSource = useCallback(
    async (target: DataSourceMode) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        if (target === 'default-dataset') {
          const ds = await fetchDefaultDataset();
          setDefaultData(ds);
        } else {
          if (!accessToken) {
            markTokenExpired();
            setErrorMsg('Sesi Google kedaluwarsa. Perbarui sesi Google untuk memuat Histori Saya.');
            return;
          }
          const items = await loadUserHistory(accessToken);
          setMyHistory(items);
        }
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          markTokenExpired();
          setErrorMsg(err.message);
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat data statistik.');
        }
      } finally {
        setLoading(false);
      }
    },
    [accessToken, markTokenExpired]
  );

  useEffect(() => {
    void loadActiveSource(source);
  }, [source, loadActiveSource]);

  // Close detail modal on Escape
  useEffect(() => {
    if (!detailModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailModal(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [detailModal]);

  const records: NormalizedStatsRecord[] = useMemo(() => {
    if (source === 'default-dataset') {
      return (defaultData?.items ?? []).map((item) => ({
        predictedClass: item.predicted_class,
        groundTruth: item.ground_truth,
        isUnanimous: item.is_unanimous,
        modelsResult: item.models_result,
      }));
    }
    return myHistory.map((item) => ({
      predictedClass: item.predictedClass,
      groundTruth: item.groundTruth,
      isUnanimous: item.isUnanimous,
      modelsResult: item.modelsResult,
    }));
  }, [source, defaultData, myHistory]);

  const stats = useMemo(() => {
    const total = records.length;
    const classCounts: Record<CXRClass, number> = {
      Normal: 0,
      Pneumonia: 0,
      Tuberkulosis: 0,
    };
    const gtClassCounts: Record<CXRClass, number> = {
      Normal: 0,
      Pneumonia: 0,
      Tuberkulosis: 0,
    };
    const unanimousByClass: Record<CXRClass, number> = {
      Normal: 0,
      Pneumonia: 0,
      Tuberkulosis: 0,
    };

    let compareCount = 0;
    let unanimousCount = 0;
    let labeledCount = 0;
    let correctCount = 0;

    const latencyValues: Record<ModelKey, number[]> = {
      mobilenetv2: [],
      resnet50: [],
      vgg16: [],
    };
    const latencyValuesByClass: Record<ModelKey, Record<CXRClass, number[]>> = {
      mobilenetv2: { Normal: [], Pneumonia: [], Tuberkulosis: [] },
      resnet50: { Normal: [], Pneumonia: [], Tuberkulosis: [] },
      vgg16: { Normal: [], Pneumonia: [], Tuberkulosis: [] },
    };

    const createEmptyClassMap = (): Record<
      CXRClass,
      { count: number; correctCount: number; labeledCount: number; confSum: number }
    > => ({
      Normal: { count: 0, correctCount: 0, labeledCount: 0, confSum: 0 },
      Pneumonia: { count: 0, correctCount: 0, labeledCount: 0, confSum: 0 },
      Tuberkulosis: { count: 0, correctCount: 0, labeledCount: 0, confSum: 0 },
    });

    const perModelClassAcc: Record<
      ModelKey,
      Record<CXRClass, { count: number; correctCount: number; labeledCount: number; confSum: number }>
    > = {
      mobilenetv2: createEmptyClassMap(),
      resnet50: createEmptyClassMap(),
      vgg16: createEmptyClassMap(),
    };

    const modelCorrect: Record<ModelKey, number> = {
      mobilenetv2: 0,
      resnet50: 0,
      vgg16: 0,
    };
    const modelLabeled: Record<ModelKey, number> = {
      mobilenetv2: 0,
      resnet50: 0,
      vgg16: 0,
    };
    const fallbackSizeMb: Record<ModelKey, number | null> = {
      mobilenetv2: null,
      resnet50: null,
      vgg16: null,
    };
    const fallbackParamsM: Record<ModelKey, number | null> = {
      mobilenetv2: null,
      resnet50: null,
      vgg16: null,
    };

    for (const rec of records) {
      if (rec.predictedClass && rec.predictedClass in classCounts) {
        classCounts[rec.predictedClass] += 1;
        if (rec.isUnanimous) {
          unanimousByClass[rec.predictedClass] += 1;
        }
      }
      if (rec.groundTruth && rec.groundTruth in gtClassCounts) {
        gtClassCounts[rec.groundTruth] += 1;
      }
      if (rec.isUnanimous !== null) {
        compareCount += 1;
        if (rec.isUnanimous) unanimousCount += 1;
      }
      if (rec.groundTruth && rec.predictedClass) {
        labeledCount += 1;
        if (rec.groundTruth === rec.predictedClass) {
          correctCount += 1;
        }
      }

      for (const m of rec.modelsResult) {
        const key = m.model_key;
        if (key in latencyValues) {
          latencyValues[key].push(m.latency_ms);
          fallbackSizeMb[key] = m.model_size_mb;
          fallbackParamsM[key] = m.num_parameters_millions;

          const predCls = m.predicted_class;
          if (predCls in perModelClassAcc[key]) {
            const bucket = perModelClassAcc[key][predCls];
            bucket.count += 1;
            bucket.confSum += m.confidence;
            latencyValuesByClass[key][predCls].push(m.latency_ms);
            if (rec.groundTruth) {
              bucket.labeledCount += 1;
              if (predCls === rec.groundTruth) {
                bucket.correctCount += 1;
              }
            }
          }

          if (rec.groundTruth) {
            modelLabeled[key] += 1;
            if (predCls === rec.groundTruth) {
              modelCorrect[key] += 1;
            }
          }
        }
      }
    }

    const consensusPct = compareCount > 0 ? (unanimousCount / compareCount) * 100 : null;
    const accuracyPct = labeledCount > 0 ? (correctCount / labeledCount) * 100 : null;

    const perModel = MODEL_SELECT_ORDER.map((spec) => {
      const live = health?.models?.[spec.key];
      const latencySummary = computeLatencySummary(latencyValues[spec.key]);
      const latencyByClass: Record<CXRClass, LatencySummaryStats> = {
        Normal: computeLatencySummary(latencyValuesByClass[spec.key].Normal),
        Pneumonia: computeLatencySummary(latencyValuesByClass[spec.key].Pneumonia),
        Tuberkulosis: computeLatencySummary(latencyValuesByClass[spec.key].Tuberkulosis),
      };

      const classBreakdown: Record<CXRClass, PerModelClassDetail> = {
        Normal: {
          count: perModelClassAcc[spec.key].Normal.count,
          correctCount: perModelClassAcc[spec.key].Normal.correctCount,
          labeledCount: perModelClassAcc[spec.key].Normal.labeledCount,
          avgConfidence:
            perModelClassAcc[spec.key].Normal.count > 0
              ? perModelClassAcc[spec.key].Normal.confSum / perModelClassAcc[spec.key].Normal.count
              : null,
        },
        Pneumonia: {
          count: perModelClassAcc[spec.key].Pneumonia.count,
          correctCount: perModelClassAcc[spec.key].Pneumonia.correctCount,
          labeledCount: perModelClassAcc[spec.key].Pneumonia.labeledCount,
          avgConfidence:
            perModelClassAcc[spec.key].Pneumonia.count > 0
              ? perModelClassAcc[spec.key].Pneumonia.confSum /
                perModelClassAcc[spec.key].Pneumonia.count
              : null,
        },
        Tuberkulosis: {
          count: perModelClassAcc[spec.key].Tuberkulosis.count,
          correctCount: perModelClassAcc[spec.key].Tuberkulosis.correctCount,
          labeledCount: perModelClassAcc[spec.key].Tuberkulosis.labeledCount,
          avgConfidence:
            perModelClassAcc[spec.key].Tuberkulosis.count > 0
              ? perModelClassAcc[spec.key].Tuberkulosis.confSum /
                perModelClassAcc[spec.key].Tuberkulosis.count
              : null,
        },
      };

      const sizeMb = live?.size_mb ?? fallbackSizeMb[spec.key];
      const paramsM = live?.num_parameters_millions ?? fallbackParamsM[spec.key];
      const modelAccPct =
        modelLabeled[spec.key] > 0
          ? (modelCorrect[spec.key] / modelLabeled[spec.key]) * 100
          : null;

      return {
        spec,
        avgLatencyMs: latencySummary.avgMs,
        latencySummary,
        latencyByClass,
        classBreakdown,
        sizeMb,
        paramsM,
        modelAccPct,
        samplesCount: latencySummary.count,
      };
    });

    const latenciesValid = perModel.filter((m) => m.avgLatencyMs !== null);
    const fastestModel =
      latenciesValid.length > 0
        ? latenciesValid.reduce((a, b) => (b.avgLatencyMs! < a.avgLatencyMs! ? b : a))
        : null;
    const maxAvgLatency = Math.max(
      ...perModel.map((m) => m.avgLatencyMs ?? 0),
      1
    );
    const maxSizeMb = Math.max(...perModel.map((m) => m.sizeMb ?? 0), 1);

    return {
      total,
      classCounts,
      gtClassCounts,
      unanimousByClass,
      compareCount,
      unanimousCount,
      consensusPct,
      labeledCount,
      correctCount,
      accuracyPct,
      perModel,
      fastestModel,
      maxAvgLatency,
      maxSizeMb,
    };
  }, [records, health]);

  const activeLatencyModel = useMemo(() => {
    if (detailModal?.type !== 'latency') return null;
    return stats.perModel.find((m) => m.spec.key === detailModal.selectedModel) ?? stats.perModel[0];
  }, [detailModal, stats.perModel]);

  return (
    <div className="space-y-4">
      {/* Top Bar: Title + Data Source Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
        <div>
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0D9488] dark:text-teal-400">
            Dasbor Evaluasi &amp; Arsitektur
          </span>
          <h2 className="mt-0.5 text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Ringkasan Statistik Nyata &amp; Spesifikasi 3 Model CNN
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Sumber Data Statistik"
            className="flex items-center gap-1 rounded-lg border border-slate-200/80 bg-[#EEF2F7] p-1 dark:border-[#1E293B] dark:bg-[#070B14]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={source === 'default-dataset'}
              onClick={() => setSource('default-dataset')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-all ${
                source === 'default-dataset'
                  ? 'bg-[#0D9488] text-white'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <Database className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Dataset Uji Default</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={source === 'my-history'}
              onClick={() => setSource('my-history')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-all ${
                source === 'my-history'
                  ? 'bg-[#0D9488] text-white'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <FolderClock className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Histori Saya</span>
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadActiveSource(source)}
            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white text-[#475569] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8] dark:hover:border-slate-600 dark:hover:bg-slate-800/80 dark:hover:text-[#F1F5F9]"
            title="Muat ulang statistik"
            aria-label="Muat ulang statistik"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-14 text-xs text-[#475569] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8]">
          <Loader2 className="h-6 w-6 animate-spin text-[#0D9488]" strokeWidth={1.75} />
          <span className="mt-2">Menghitung metrik statistik dari data aktual...</span>
        </div>
      ) : (
        <>
          {/* KPI Row */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
              <div className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                Total Rekaman Dianalisis
              </div>
              <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {stats.total.toLocaleString('id-ID')}
              </div>
              <div className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                {source === 'default-dataset' ? 'Partisi test Kaggle' : 'Arsip Google Drive Anda'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488]" strokeWidth={1.75} />
                <span>Konsensus 3 Model</span>
              </div>
              <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#0D9488] dark:text-teal-300">
                {stats.consensusPct !== null
                  ? `${formatDecimalId(stats.consensusPct, 2)}%`
                  : '—'}
              </div>
              <div className="mt-0.5 font-mono tabular-nums text-[11px] text-[#475569] dark:text-[#94A3B8]">
                {stats.compareCount > 0
                  ? `${stats.unanimousCount} dari ${stats.compareCount} uji komparasi`
                  : 'Belum ada uji komparasi'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
              <div className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                Akurasi (Berlabel GT)
              </div>
              <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#0F4C81] dark:text-sky-300">
                {stats.accuracyPct !== null
                  ? `${formatDecimalId(stats.accuracyPct, 2)}%`
                  : '—'}
              </div>
              <div className="mt-0.5 font-mono tabular-nums text-[11px] text-[#475569] dark:text-[#94A3B8]">
                {stats.labeledCount > 0
                  ? `${stats.correctCount}/${stats.labeledCount} tepat sasaran`
                  : 'Belum ada label ground truth'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                <Clock className="h-3.5 w-3.5 text-[#0F4C81] dark:text-teal-400" strokeWidth={1.75} />
                <span>Rata-rata Tercepat</span>
              </div>
              <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {stats.fastestModel?.avgLatencyMs != null
                  ? `${formatDecimalId(stats.fastestModel.avgLatencyMs, 2)} ms`
                  : '—'}
              </div>
              <div className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                {stats.fastestModel ? stats.fastestModel.spec.displayName : 'Menunggu data'}
              </div>
            </div>
          </div>

          {/* Class Distribution + Efficiency Comparison */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Class Distribution (Interactive Click Drill-Down) */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  Distribusi Prediksi 3 Kelas
                </h3>
                <span className="text-[10px] font-medium text-[#0D9488] dark:text-teal-400">
                  Klik rincian
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {CLASS_ORDER.map((cls) => {
                  const count = stats.classCounts[cls];
                  const pct = stats.total > 0 ? (count / stats.total) * 100 : 0;
                  const style = CLASS_STYLE_MAP[cls];
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => setDetailModal({ type: 'class', selectedClass: cls })}
                      className="group block w-full cursor-pointer rounded-lg border border-transparent px-2.5 py-2 text-left transition-all hover:border-slate-200 hover:bg-[#F8FAFC] dark:hover:border-[#1E293B] dark:hover:bg-[#070B14]/70"
                      title={`Klik untuk melihat rincian prediksi kelas ${cls} per model`}
                    >
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                          <span>{cls}</span>
                          <ChevronRight
                            className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0D9488]"
                            strokeWidth={1.75}
                          />
                        </span>
                        <span className="font-mono tabular-nums text-[#475569] dark:text-[#94A3B8]">
                          <strong className="text-[#0F172A] dark:text-[#F1F5F9]">{count}</strong> (
                          {formatDecimalId(pct, 2)}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${style.barColor}`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Average Latency & Weight Size Comparison */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none lg:col-span-2">
              <div className="grid h-full grid-cols-1 divide-y divide-slate-200/80 dark:divide-[#1E293B] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                {/* Avg Latency (Interactive Click Drill-Down) */}
                <div className="p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                      <Clock className="h-3.5 w-3.5 text-[#0D9488]" strokeWidth={1.75} />
                      <span>Rata-rata Latensi Inferensi (ms)</span>
                    </div>
                    <span className="whitespace-nowrap text-[10px] font-medium text-[#0D9488] dark:text-teal-400">
                      Klik rincian
                    </span>
                  </div>
                  <div className="space-y-2">
                    {stats.perModel.map((m) => {
                      const isFastest =
                        stats.fastestModel?.spec.key === m.spec.key && m.avgLatencyMs !== null;
                      const widthPct =
                        m.avgLatencyMs !== null
                          ? Math.max(6, (m.avgLatencyMs / stats.maxAvgLatency) * 100)
                          : 0;
                      return (
                        <button
                          key={m.spec.key}
                          type="button"
                          onClick={() =>
                            setDetailModal({ type: 'latency', selectedModel: m.spec.key })
                          }
                          className="group block w-full cursor-pointer rounded-lg border border-transparent px-2.5 py-2 text-left transition-all hover:border-slate-200 hover:bg-[#F8FAFC] dark:hover:border-[#1E293B] dark:hover:bg-[#070B14]/70"
                          title={`Klik untuk melihat rincian statistik latensi ${m.spec.displayName}`}
                        >
                          <div className="mb-1.5 flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              <span>{m.spec.displayName}</span>
                              <ChevronRight
                                className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0D9488]"
                                strokeWidth={1.75}
                              />
                            </span>
                            <span
                              className={`font-mono tabular-nums ${
                                isFastest
                                  ? 'font-semibold text-[#0D9488] dark:text-teal-300'
                                  : 'text-[#475569] dark:text-[#94A3B8]'
                              }`}
                            >
                              {m.avgLatencyMs !== null
                                ? `${formatDecimalId(m.avgLatencyMs, 2)} ms`
                                : '—'}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                isFastest ? 'bg-[#0D9488]' : 'bg-slate-400 dark:bg-slate-600'
                              }`}
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Weight Size (MB) */}
                <div className="p-5">
                  <div className="mb-4 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                    <HardDrive
                      className="h-3.5 w-3.5 text-[#0F4C81] dark:text-sky-400"
                      strokeWidth={1.75}
                    />
                    <span>Ukuran Bobot Model (MB)</span>
                  </div>
                  <div className="space-y-3.5">
                    {stats.perModel.map((m) => {
                      const isLightest = m.spec.key === 'mobilenetv2';
                      const widthPct =
                        m.sizeMb !== null ? Math.max(3, (m.sizeMb / stats.maxSizeMb) * 100) : 0;
                      return (
                        <div key={m.spec.key}>
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              {m.spec.displayName}
                            </span>
                            <span
                              className={`font-mono tabular-nums ${
                                isLightest
                                  ? 'font-semibold text-[#0F4C81] dark:text-sky-300'
                                  : 'text-[#475569] dark:text-[#94A3B8]'
                              }`}
                            >
                              {m.sizeMb !== null ? `${formatDecimalId(m.sizeMb, 2)} MB` : '—'}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                isLightest ? 'bg-[#0F4C81] dark:bg-sky-400' : 'bg-slate-400 dark:bg-slate-600'
                              }`}
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Technical Specification & Measured Performance Table */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-5 py-3.5 dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[#0F4C81] dark:text-teal-400" strokeWidth={1.75} />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#0F172A] dark:text-[#F1F5F9]">
                  Spesifikasi Teknis &amp; Ringkasan Performa 3 Arsitektur CNN
                </h3>
              </div>
              <span className="font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
                Uji McNemar Bab IV: p &gt; 0,05 (setara secara statistik)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead className="border-b border-slate-200/80 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-2.5">Arsitektur &amp; Paradigma</th>
                    <th className="whitespace-nowrap px-4 py-2.5">Lapisan Klasifikasi</th>
                    <th className="whitespace-nowrap px-4 py-2.5">Target Grad-CAM</th>
                    <th className="whitespace-nowrap px-4 py-2.5 text-right">Parameter</th>
                    <th className="whitespace-nowrap px-4 py-2.5 text-right">Ukuran Bobot</th>
                    <th className="whitespace-nowrap px-4 py-2.5 text-right">Rata-rata Latensi</th>
                    <th className="whitespace-nowrap px-4 py-2.5 text-right">Akurasi GT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                  {stats.perModel.map((m) => (
                    <tr
                      key={m.spec.key}
                      className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                          <span>{m.spec.displayName}</span>
                          {m.spec.isDefault && (
                            <span className="rounded border border-[#0D9488]/30 bg-[#0D9488]/10 px-1.5 text-[10px] font-medium text-[#0D9488] dark:text-teal-300">
                              Default
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          {m.spec.paradigm}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#0F172A] dark:text-[#F1F5F9]">
                        {m.spec.classifierHead}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#0F172A] dark:text-[#F1F5F9]">
                        {m.spec.targetLayer}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                        {m.paramsM !== null ? `${formatDecimalId(m.paramsM, 2)} Juta` : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                        {m.sizeMb !== null ? `${formatDecimalId(m.sizeMb, 2)} MB` : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0D9488] dark:text-teal-300">
                        {m.avgLatencyMs !== null
                          ? `${formatDecimalId(m.avgLatencyMs, 2)} ms`
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0F4C81] dark:text-sky-300">
                        {m.modelAccPct !== null ? `${formatDecimalId(m.modelAccPct, 2)}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ==================== MODAL DETAIL DISTRIBUSI PREDIKSI PER MODEL ==================== */}
      {detailModal?.type === 'class' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/70 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Rincian Prediksi Kelas ${detailModal.selectedClass}`}
          onClick={() => setDetailModal(null)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#1E293B] dark:bg-[#0F172A]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 bg-[#F8FAFC] px-5 py-3.5 dark:border-[#1E293B] dark:bg-[#070B14]">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 shrink-0 text-[#0D9488]" strokeWidth={1.75} />
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Rincian Prediksi per Model — Kelas {detailModal.selectedClass}
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Sumber:{' '}
                    {source === 'default-dataset'
                      ? 'Dataset Uji Default (Test Kaggle)'
                      : 'Histori Saya (Google Drive)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                aria-label="Tutup rincian prediksi"
                className="rounded-lg p-1 text-[#475569] hover:bg-slate-200/60 dark:text-[#94A3B8] dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Class Switcher Tabs */}
            <div className="border-b border-slate-200/80 px-5 py-2.5 dark:border-[#1E293B]">
              <div className="flex flex-wrap items-center gap-1.5">
                {CLASS_ORDER.map((cls) => {
                  const active = detailModal.selectedClass === cls;
                  const clsStyle = CLASS_STYLE_MAP[cls];
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => setDetailModal({ type: 'class', selectedClass: cls })}
                      className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0D9488] dark:border-teal-400 dark:text-teal-300'
                          : 'border-slate-200 bg-[#F8FAFC] text-[#475569] hover:bg-slate-100 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8] dark:hover:bg-slate-800/80 dark:hover:text-[#F1F5F9]'
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${clsStyle.barColor}`} />
                      <span>{cls}</span>
                      <span className="font-mono tabular-nums text-[10px] opacity-80">
                        ({stats.classCounts[cls]})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Body */}
            <div className="space-y-4 p-5">
              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-2.5 rounded-lg border border-slate-200/80 bg-[#F8FAFC] p-3 text-xs dark:border-[#1E293B] dark:bg-[#070B14]">
                <div>
                  <div className="text-[10px] font-medium uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
                    Prediksi Konsensus
                  </div>
                  <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {stats.classCounts[detailModal.selectedClass]}
                    <span className="ml-1 text-[11px] font-normal text-[#475569] dark:text-[#94A3B8]">
                      (
                      {formatDecimalId(
                        stats.total > 0
                          ? (stats.classCounts[detailModal.selectedClass] / stats.total) * 100
                          : 0,
                        2
                      )}
                      %)
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
                    Sepakat 3/3 Model
                  </div>
                  <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#0D9488] dark:text-teal-300">
                    {stats.unanimousByClass[detailModal.selectedClass]}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
                    Ground Truth Aktual
                  </div>
                  <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#0F4C81] dark:text-sky-300">
                    {stats.labeledCount > 0 ? stats.gtClassCounts[detailModal.selectedClass] : '—'}
                  </div>
                </div>
              </div>

              {/* Per-Model Prediction Breakdown */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
                  Jumlah Citra Diprediksi {detailModal.selectedClass} per Arsitektur
                </div>
                {stats.perModel.map((m) => {
                  const detail = m.classBreakdown[detailModal.selectedClass];
                  const sharePct = m.samplesCount > 0 ? (detail.count / m.samplesCount) * 100 : 0;
                  const precisionPct =
                    detail.labeledCount > 0
                      ? (detail.correctCount / detail.labeledCount) * 100
                      : null;
                  const clsStyle = CLASS_STYLE_MAP[detailModal.selectedClass];

                  return (
                    <div
                      key={m.spec.key}
                      className="rounded-lg border border-slate-200/80 bg-white p-3 dark:border-[#1E293B] dark:bg-[#070B14]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {m.spec.displayName}
                          </span>
                          <span className="font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#94A3B8]">
                            (dari {m.samplesCount} uji)
                          </span>
                        </div>
                        <div className="font-mono tabular-nums text-xs">
                          <strong className="text-sm text-[#0F172A] dark:text-[#F1F5F9]">
                            {detail.count}
                          </strong>{' '}
                          <span className="text-[#475569] dark:text-[#94A3B8]">
                            citra ({formatDecimalId(sharePct, 2)}%)
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${clsStyle.barColor}`}
                          style={{ width: `${Math.min(100, sharePct)}%` }}
                        />
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        <span>
                          Rata-rata keyakinan:{' '}
                          <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                            {detail.avgConfidence !== null
                              ? `${formatDecimalId(detail.avgConfidence, 2)}%`
                              : '—'}
                          </strong>
                        </span>
                        {detail.labeledCount > 0 && precisionPct !== null && (
                          <span>
                            Tepat GT:{' '}
                            <strong className="text-[#0D9488] dark:text-teal-300">
                              {detail.correctCount}/{detail.labeledCount}
                            </strong>{' '}
                            ({formatDecimalId(precisionPct, 2)}%)
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200/80 bg-[#F8FAFC] px-5 py-3 dark:border-[#1E293B] dark:bg-[#070B14]">
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL DETAIL LATENSI INFERENSI PER MODEL ==================== */}
      {detailModal?.type === 'latency' && activeLatencyModel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/70 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Rincian Latensi Inferensi ${activeLatencyModel.spec.displayName}`}
          onClick={() => setDetailModal(null)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#1E293B] dark:bg-[#0F172A]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 bg-[#F8FAFC] px-5 py-3.5 dark:border-[#1E293B] dark:bg-[#070B14]">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-[#0D9488]" strokeWidth={1.75} />
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Rincian Latensi Inferensi — {activeLatencyModel.spec.displayName}
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Dihitung dari {activeLatencyModel.samplesCount} pengukuran aktual (
                    {source === 'default-dataset' ? 'Dataset Uji Default' : 'Histori Saya'})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                aria-label="Tutup rincian latensi"
                className="rounded-lg p-1 text-[#475569] hover:bg-slate-200/60 dark:text-[#94A3B8] dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Model Switcher Tabs */}
            <div className="border-b border-slate-200/80 px-5 py-2.5 dark:border-[#1E293B]">
              <div className="flex flex-wrap items-center gap-1.5">
                {stats.perModel.map((m) => {
                  const active = detailModal.selectedModel === m.spec.key;
                  return (
                    <button
                      key={m.spec.key}
                      type="button"
                      onClick={() => setDetailModal({ type: 'latency', selectedModel: m.spec.key })}
                      className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0D9488] dark:border-teal-400 dark:text-teal-300'
                          : 'border-slate-200 bg-[#F8FAFC] text-[#475569] hover:bg-slate-100 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8] dark:hover:bg-slate-800/80 dark:hover:text-[#F1F5F9]'
                      }`}
                    >
                      <span>{m.spec.displayName}</span>
                      <span className="font-mono tabular-nums text-[10px] opacity-80">
                        {m.avgLatencyMs !== null
                          ? `${formatDecimalId(m.avgLatencyMs, 2)} ms`
                          : '—'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Body */}
            <div className="space-y-4 p-5">
              {/* 5 Percentile / Summary Cards */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {[
                  {
                    label: 'Rata-rata',
                    val: activeLatencyModel.latencySummary.avgMs,
                    accent: true,
                  },
                  {
                    label: 'Median (P50)',
                    val: activeLatencyModel.latencySummary.medianMs,
                    accent: false,
                  },
                  {
                    label: 'Tercepat',
                    val: activeLatencyModel.latencySummary.minMs,
                    accent: false,
                  },
                  {
                    label: 'Persentil 95',
                    val: activeLatencyModel.latencySummary.p95Ms,
                    accent: false,
                  },
                  {
                    label: 'Terlambat',
                    val: activeLatencyModel.latencySummary.maxMs,
                    accent: false,
                  },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-lg border border-slate-200/80 bg-[#F8FAFC] p-2.5 dark:border-[#1E293B] dark:bg-[#070B14]"
                  >
                    <div className="text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                      {metric.label}
                    </div>
                    <div
                      className={`mt-1 whitespace-nowrap font-mono tabular-nums text-xs font-semibold ${
                        metric.accent
                          ? 'text-[#0D9488] dark:text-teal-300'
                          : 'text-[#0F172A] dark:text-[#F1F5F9]'
                      }`}
                    >
                      {metric.val !== null ? `${formatDecimalId(metric.val, 2)} ms` : '—'}
                    </div>
                  </div>
                ))}
              </div>

              {/* Per-Class Latency Breakdown for Selected Model */}
              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
                  Rata-rata Latensi {activeLatencyModel.spec.displayName} per Kelas Prediksi
                </div>
                <div className="overflow-hidden rounded-lg border border-slate-200/80 dark:border-[#1E293B]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-slate-200/80 bg-[#F8FAFC] text-[10px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
                      <tr>
                        <th className="px-3 py-2">Kelas Prediksi</th>
                        <th className="px-3 py-2 text-right">Jumlah</th>
                        <th className="px-3 py-2 text-right">Rata-rata</th>
                        <th className="px-3 py-2 text-right">Min – Maks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                      {CLASS_ORDER.map((cls) => {
                        const clsStat = activeLatencyModel.latencyByClass[cls];
                        const clsStyle = CLASS_STYLE_MAP[cls];
                        return (
                          <tr key={cls}>
                            <td className="px-3 py-2 font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                              <span className="inline-flex items-center gap-1.5">
                                <span className={`h-2 w-2 rounded-full ${clsStyle.barColor}`} />
                                <span>{cls}</span>
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[#475569] dark:text-[#94A3B8]">
                              {clsStat.count}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              {clsStat.avgMs !== null
                                ? `${formatDecimalId(clsStat.avgMs, 2)} ms`
                                : '—'}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums text-[11px] text-[#475569] dark:text-[#94A3B8]">
                              {clsStat.minMs !== null && clsStat.maxMs !== null
                                ? `${formatDecimalId(clsStat.minMs, 2)} – ${formatDecimalId(clsStat.maxMs, 2)} ms`
                                : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Compact 3-Model Comparison Table */}
              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
                  Perbandingan Latensi Seluruh Model
                </div>
                <div className="overflow-hidden rounded-lg border border-slate-200/80 dark:border-[#1E293B]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-slate-200/80 bg-[#F8FAFC] text-[10px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
                      <tr>
                        <th className="px-3 py-2">Model</th>
                        <th className="px-3 py-2 text-right">Rata-rata</th>
                        <th className="px-3 py-2 text-right">Median</th>
                        <th className="px-3 py-2 text-right">Rasio vs Tercepat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                      {stats.perModel.map((m) => {
                        const isSelected = m.spec.key === activeLatencyModel.spec.key;
                        const ratio =
                          m.avgLatencyMs !== null && stats.fastestModel?.avgLatencyMs
                            ? m.avgLatencyMs / stats.fastestModel.avgLatencyMs
                            : null;
                        return (
                          <tr
                            key={m.spec.key}
                            className={
                              isSelected ? 'bg-[#0D9488]/6 dark:bg-teal-950/30' : undefined
                            }
                          >
                            <td className="px-3 py-2 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              {m.spec.displayName}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#0D9488] dark:text-teal-300">
                              {m.avgLatencyMs !== null
                                ? `${formatDecimalId(m.avgLatencyMs, 2)} ms`
                                : '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[#475569] dark:text-[#94A3B8]">
                              {m.latencySummary.medianMs !== null
                                ? `${formatDecimalId(m.latencySummary.medianMs, 2)} ms`
                                : '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                              {ratio !== null
                                ? ratio <= 1.005
                                  ? '1,00× (Tercepat)'
                                  : `${formatDecimalId(ratio, 2)}×`
                                : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200/80 bg-[#F8FAFC] px-5 py-3 dark:border-[#1E293B] dark:bg-[#070B14]">
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
