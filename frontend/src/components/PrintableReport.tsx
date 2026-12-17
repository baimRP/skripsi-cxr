import { useMemo } from 'react';
import { ShieldAlert } from 'lucide-react';
import {
  formatDecimalId,
  type CXRClass,
  type GoogleUserProfile,
  type PredictResponse,
} from '../types';

interface PrintableReportProps {
  data: PredictResponse | null;
  caseCode: string;
  notes: string;
  operator: GoogleUserProfile | null;
}

const PRINT_BADGE_STYLES: Record<CXRClass, string> = {
  Normal: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
  Pneumonia: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
  Tuberkulosis: 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]',
};

/**
 * Dedicated A4 Portrait printable report rendered exclusively in `@media print`.
 * Guarantees zero horizontal clipping on comparison tables (`table-fixed text-[8.5pt]`)
 * and full preservation of semantic colors, Grad-CAM overlays, and trade-off bars.
 */
export function PrintableReport({
  data,
  caseCode,
  notes,
  operator,
}: PrintableReportProps) {
  const printedAt = useMemo(
    () =>
      new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'long',
        timeStyle: 'short',
      }).format(new Date()),
    [data]
  );

  if (!data) return null;

  const isCompare = data.mode === 'compare';
  const results = data.results;
  const consensus = data.consensus;
  const singleResult = data.result;

  const primaryClass: CXRClass | null = isCompare
    ? (consensus?.agreed_class ?? null)
    : (singleResult?.predicted_class ?? null);

  const primaryConfidence: number | null = isCompare
    ? (consensus?.highest_confidence_model.confidence ?? null)
    : (singleResult?.confidence ?? null);

  const layman = isCompare ? consensus?.layman_summary : singleResult?.layman_summary;

  // Trade-off bars calculations
  const maxLatency = Math.max(...results.map((r) => r.latency_ms), 1);
  const maxSizeMb = Math.max(...results.map((r) => r.model_size_mb), 1);
  const fastest = results.reduce((a, b) => (b.latency_ms < a.latency_ms ? b : a), results[0]);
  const lightest = results.reduce(
    (a, b) => (b.model_size_mb < a.model_size_mb ? b : a),
    results[0]
  );
  const sortedBySpeed = [...results].sort((a, b) => a.latency_ms - b.latency_ms);
  const sortedByMemory = [...results].sort((a, b) => a.model_size_mb - b.model_size_mb);

  return (
    <article className="hidden print:block w-full bg-white text-[#0F172A]">
      {/* 1. Formal A4 Header */}
      <header className="border-b-2 border-[#0F4C81] pb-3">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[8.5pt] font-semibold uppercase tracking-wider text-[#0D9488]">
              Laporan Hasil Penapisan Awal Radiografi Toraks (CXR)
            </div>
            <h1 className="mt-0.5 text-[14pt] font-bold leading-tight text-[#0F172A]">
              Sistem Klasifikasi CNN 3 Kelas &amp; Visualisasi Grad-CAM
            </h1>
            <p className="mt-0.5 text-[8.5pt] text-[#475569]">
              Mode Analisis:{' '}
              <strong className="text-[#0F172A]">
                {isCompare
                  ? 'Komparasi 3 Arsitektur (VGG-16, ResNet-50, MobileNetV2)'
                  : `Model Tunggal (${singleResult?.model_name ?? ''})`}
              </strong>{' '}
              · Device {data.device.toUpperCase()}
            </p>
          </div>

          <div className="shrink-0 text-right font-mono tabular-nums text-[8pt] leading-snug text-[#475569]">
            <div>
              Kode Kasus:{' '}
              <strong className="text-[#0F172A]">{caseCode || '—'}</strong>
            </div>
            <div>Berkas: {data.filename || 'Citra CXR'}</div>
            <div>
              Dimensi Asli: {data.original_dimensions.width} × {data.original_dimensions.height} px
            </div>
            <div>Waktu Cetak: {printedAt}</div>
            {operator && (
              <div>
                Operator: {operator.name} ({operator.email})
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. Ringkasan Klasifikasi, Konsensus & Penjelasan Awam */}
      <section className="mt-3.5 break-inside-avoid rounded-lg border border-[#CBD5E1] border-l-4 border-l-[#0F4C81] p-3.5">
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] pb-2.5">
          <div>
            <div className="text-[8pt] font-semibold uppercase tracking-wider text-[#475569]">
              {isCompare ? 'Status Konsensus Antar-Model' : 'Status Indikasi Kelas'}
            </div>
            <div className="mt-1 flex items-center gap-2">
              {primaryClass ? (
                <span
                  className={`inline-block rounded border px-2.5 py-0.5 text-[10pt] font-bold ${PRINT_BADGE_STYLES[primaryClass]}`}
                >
                  {primaryClass}
                </span>
              ) : (
                <span className="inline-block rounded border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[10pt] font-bold text-[#991B1B]">
                  Prediksi Berbeda Antar-Model
                </span>
              )}
              {isCompare && consensus && (
                <span className="text-[8.5pt] font-medium text-[#475569]">
                  ({consensus.agreement_count}/{consensus.total_models} model sepakat)
                </span>
              )}
            </div>
          </div>

          {primaryConfidence !== null && (
            <div className="text-right">
              <div className="text-[8pt] text-[#475569]">
                {isCompare ? 'Keyakinan Tertinggi' : 'Tingkat Keyakinan'}
              </div>
              <div className="font-mono tabular-nums text-[16pt] font-bold text-[#0F172A]">
                {formatDecimalId(primaryConfidence, 2)}%
              </div>
            </div>
          )}
        </div>

        {layman && (
          <div className="mt-2.5 space-y-1.5 text-[8.5pt] leading-relaxed text-[#334155]">
            <div className="font-semibold text-[#0F172A]">{layman.title}</div>
            <p>
              {isCompare && consensus ? `${consensus.summary} ` : ''}
              {layman.explanation} {layman.confidence_note}
            </p>
            <p className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[8pt] text-[#0F172A]">
              <strong>Saran Langkah Lanjut:</strong> {layman.next_step}
            </p>
          </div>
        )}
      </section>

      {/* 3. Visualisasi Citra CXR Asli & Overlay Grad-CAM */}
      <section className="mt-3.5 break-inside-avoid">
        <div className="mb-1.5 flex items-center justify-between text-[8.5pt] font-semibold uppercase tracking-wider text-[#0F172A]">
          <span>Visualisasi Citra CXR Asli &amp; Peta Aktivasi Grad-CAM</span>
          <span className="font-mono font-normal text-[#475569]">Resolusi Masukan 224 × 224 RGB</span>
        </div>

        <div
          className={`grid gap-2.5 ${
            isCompare ? 'grid-cols-4' : 'grid-cols-2'
          }`}
        >
          <div className="overflow-hidden rounded border border-[#CBD5E1] bg-[#0B1120]">
            <div className="border-b border-slate-700 bg-[#0F172A] px-2 py-1 font-mono text-[7.5pt] font-semibold text-white">
              Citra CXR Asli
            </div>
            <img
              src={data.original_image_base64}
              alt="Citra CXR Asli"
              className={`mx-auto block w-full object-contain ${
                isCompare ? 'h-36' : 'h-48'
              }`}
            />
          </div>

          {results.map((item) => (
            <div
              key={item.model_key}
              className="overflow-hidden rounded border border-[#CBD5E1] bg-[#0B1120]"
            >
              <div className="flex items-center justify-between gap-1 border-b border-slate-700 bg-[#0F172A] px-2 py-1 font-mono text-[7.5pt] text-white">
                <span className="truncate font-semibold">{item.model_name}</span>
                <span className="shrink-0 tabular-nums text-slate-300">
                  {formatDecimalId(item.confidence, 1)}%
                </span>
              </div>
              <img
                src={item.gradcam_overlay_base64}
                alt={`Overlay Grad-CAM ${item.model_name}`}
                className={`mx-auto block w-full object-contain ${
                  isCompare ? 'h-36' : 'h-48'
                }`}
              />
              <div className="border-t border-slate-800 bg-[#0F172A] px-2 py-0.5 font-mono text-[7pt] text-slate-300">
                {item.predicted_class} · {item.target_layer}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-1.5 flex items-center gap-2 text-[7.5pt] text-[#475569]">
          <span className="shrink-0 font-mono">Rendah (0,00 · Biru)</span>
          <div className="jet-colormap-bar h-2 flex-1 rounded-sm border border-[#CBD5E1]" />
          <span className="shrink-0 font-mono">Tinggi (1,00 · Merah)</span>
        </div>
      </section>

      {/* 4. Tabel Perbandingan & Probabilitas Softmax (100% Fit A4 Portrait, Zero Clipping) */}
      <section className="mt-3.5 break-inside-avoid">
        <div className="mb-1.5 text-[8.5pt] font-semibold uppercase tracking-wider text-[#0F172A]">
          Tabel Probabilitas Softmax &amp; Metrik Komputasi Arsitektur
        </div>

        <table className="w-full table-fixed border-collapse border border-[#CBD5E1] text-[8.5pt]">
          <thead>
            <tr className="bg-[#F1F5F9] text-left text-[7.5pt] font-semibold uppercase text-[#334155]">
              <th className="w-[18%] border border-[#CBD5E1] px-1.5 py-1.5 break-words">
                Arsitektur
              </th>
              <th className="w-[13%] border border-[#CBD5E1] px-1.5 py-1.5 break-words">
                Prediksi
              </th>
              <th className="w-[10%] border border-[#CBD5E1] px-1.5 py-1.5 text-right break-words">
                Normal
              </th>
              <th className="w-[11%] border border-[#CBD5E1] px-1.5 py-1.5 text-right break-words">
                Pneumonia
              </th>
              <th className="w-[10%] border border-[#CBD5E1] px-1.5 py-1.5 text-right break-words">
                TB
              </th>
              <th className="w-[13%] border border-[#CBD5E1] px-1.5 py-1.5 text-right break-words">
                Latensi
              </th>
              <th className="w-[12%] border border-[#CBD5E1] px-1.5 py-1.5 text-right break-words">
                Parameter
              </th>
              <th className="w-[13%] border border-[#CBD5E1] px-1.5 py-1.5 text-right break-words">
                Ukuran Bobot
              </th>
            </tr>
          </thead>
          <tbody>
            {results.map((item) => (
              <tr key={item.model_key} className="bg-white">
                <td className="border border-[#CBD5E1] px-1.5 py-1.5 break-words">
                  <div className="font-semibold text-[#0F172A]">{item.model_name}</div>
                  <div className="text-[7pt] text-[#64748B]">{item.paradigm}</div>
                </td>
                <td className="border border-[#CBD5E1] px-1.5 py-1.5 break-words">
                  <span
                    className={`inline-block rounded border px-1.5 py-0.5 text-[7.5pt] font-semibold ${PRINT_BADGE_STYLES[item.predicted_class]}`}
                  >
                    {item.predicted_class}
                  </span>
                </td>
                <td className="border border-[#CBD5E1] px-1.5 py-1.5 text-right font-mono tabular-nums break-words">
                  {formatDecimalId(item.probabilities.Normal, 2)}%
                </td>
                <td className="border border-[#CBD5E1] px-1.5 py-1.5 text-right font-mono tabular-nums break-words">
                  {formatDecimalId(item.probabilities.Pneumonia, 2)}%
                </td>
                <td className="border border-[#CBD5E1] px-1.5 py-1.5 text-right font-mono tabular-nums break-words">
                  {formatDecimalId(item.probabilities.Tuberkulosis, 2)}%
                </td>
                <td className="border border-[#CBD5E1] px-1.5 py-1.5 text-right font-mono tabular-nums font-semibold text-[#0F4C81] break-words">
                  {formatDecimalId(item.latency_ms, 2)} ms
                </td>
                <td className="border border-[#CBD5E1] px-1.5 py-1.5 text-right font-mono tabular-nums break-words">
                  {formatDecimalId(item.num_parameters_millions, 2)}M
                </td>
                <td className="border border-[#CBD5E1] px-1.5 py-1.5 text-right font-mono tabular-nums break-words">
                  {formatDecimalId(item.model_size_mb, 2)} MB
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* 5. Grafik Batang Proporsional Trade-Off Efisiensi Komputasi */}
      {results.length > 1 && (
        <section className="mt-3.5 break-inside-avoid rounded-lg border border-[#CBD5E1] p-3">
          <div className="mb-2 text-[8.5pt] font-semibold uppercase tracking-wider text-[#0F172A]">
            Visualisasi Trade-Off Komputasi (Kecepatan Inferensi &amp; Bobot Memori)
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Speed */}
            <div>
              <div className="mb-1.5 text-[8pt] font-semibold text-[#334155]">
                Kecepatan Inferensi (ms · lebih rendah lebih cepat)
              </div>
              <div className="space-y-1.5">
                {sortedBySpeed.map((item) => {
                  const isFast = item.model_key === fastest.model_key;
                  const pct = Math.max(6, (item.latency_ms / maxLatency) * 100);
                  return (
                    <div key={item.model_key} className="text-[7.5pt]">
                      <div className="mb-0.5 flex justify-between">
                        <span className={isFast ? 'font-bold text-[#065F46]' : 'text-[#334155]'}>
                          {item.model_name}
                          {isFast ? ' (Tercepat)' : ''}
                        </span>
                        <span className="font-mono tabular-nums font-semibold">
                          {formatDecimalId(item.latency_ms, 2)} ms
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                        <div
                          className={`h-full rounded-full ${isFast ? 'bg-[#0D9488]' : 'bg-[#94A3B8]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Memory */}
            <div>
              <div className="mb-1.5 text-[8pt] font-semibold text-[#334155]">
                Bobot Memori (MB) &amp; Parameter
              </div>
              <div className="space-y-1.5">
                {sortedByMemory.map((item) => {
                  const isLight = item.model_key === lightest.model_key;
                  const pct = Math.max(3, (item.model_size_mb / maxSizeMb) * 100);
                  return (
                    <div key={item.model_key} className="text-[7.5pt]">
                      <div className="mb-0.5 flex justify-between">
                        <span className={isLight ? 'font-bold text-[#0F4C81]' : 'text-[#334155]'}>
                          {item.model_name}
                          {isLight ? ' (Paling Ringan)' : ''}
                        </span>
                        <span className="font-mono tabular-nums font-semibold">
                          {formatDecimalId(item.model_size_mb, 2)} MB (
                          {formatDecimalId(item.num_parameters_millions, 2)}M)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                        <div
                          className={`h-full rounded-full ${isLight ? 'bg-[#0F4C81]' : 'bg-[#94A3B8]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 6. Catatan Klinis & Disclaimer Medis Resmi */}
      <footer className="mt-3.5 space-y-2 break-inside-avoid">
        {notes.trim() && (
          <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 text-[8pt]">
            <div className="font-semibold uppercase tracking-wide text-[#334155]">
              Catatan Klinis Kasus
            </div>
            <p className="mt-0.5 whitespace-pre-wrap text-[#0F172A]">{notes.trim()}</p>
          </div>
        )}

        <div className="flex items-start gap-2 rounded border border-[#CBD5E1] border-l-4 border-l-[#0F4C81] bg-[#F8FAFC] p-2.5 text-[8pt] leading-relaxed text-[#334155]">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F4C81]" strokeWidth={1.75} />
          <p>
            <strong className="text-[#0F172A]">Disclaimer Medis Resmi: </strong>
            {data.disclaimer}
          </p>
        </div>
      </footer>
    </article>
  );
}
