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
  Normal: 'border-[#2b5945] bg-[#f7f7f7] text-[#1e2124]',
  Pneumonia: 'border-[#9a6700] bg-[#f7f7f7] text-[#1e2124]',
  Tuberkulosis: 'border-[#ff4136] bg-[#f7f7f7] text-[#1e2124]',
};

/**
 * Prints the rendered `.cxr-print-report` inside a clean, isolated light-mode iframe
 * so browser Print Preview never inherits dark-mode backgrounds, sticky headers,
 * or parent page scroll offsets (preventing top clipping and dark margins).
 */
export function printClinicalReport(): void {
  const reportEl = document.querySelector<HTMLElement>('.cxr-print-report');
  if (!reportEl) {
    window.print();
    return;
  }

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const iframeWin = iframe.contentWindow;
  const iframeDoc = iframeWin?.document;
  if (!iframeWin || !iframeDoc) {
    iframe.remove();
    window.print();
    return;
  }

  // Copy active stylesheets & inline styles from parent document (without html.dark)
  const headStyles: string[] = [];
  document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    headStyles.push(node.outerHTML);
  });

  const safeTitle = document.title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cleanHtml = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <title>${safeTitle}</title>
    ${headStyles.join('\n')}
    <style>
      @page {
        size: A4 portrait;
        margin: 12mm;
      }
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        box-sizing: border-box;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        height: auto !important;
        min-height: 0 !important;
        background: #ffffff !important;
        background-image: none !important;
        color: #1e2124 !important;
        overflow: visible !important;
        scroll-behavior: auto !important;
      }
      .cxr-print-report {
        display: block !important;
        position: static !important;
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #1e2124 !important;
      }
    </style>
  </head>
  <body>
    ${reportEl.outerHTML}
  </body>
</html>`;

  iframeDoc.open();
  iframeDoc.write(cleanHtml);
  iframeDoc.close();

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    iframe.remove();
  };

  iframeWin.addEventListener('afterprint', cleanup, { once: true });

  const waitAndPrint = async () => {
    try {
      const links = Array.from(iframeDoc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'));
      await Promise.all(
        links.map(
          (link) =>
            new Promise<void>((resolve) => {
              if (link.sheet) {
                resolve();
                return;
              }
              link.addEventListener('load', () => resolve(), { once: true });
              link.addEventListener('error', () => resolve(), { once: true });
              setTimeout(resolve, 600);
            })
        )
      );

      const imgs = Array.from(iframeDoc.querySelectorAll<HTMLImageElement>('img'));
      await Promise.all(
        imgs.map(
          (img) =>
            new Promise<void>((resolve) => {
              if (img.complete) {
                resolve();
                return;
              }
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
              setTimeout(resolve, 600);
            })
        )
      );
    } catch {
      // Proceed to print even if a resource check throws
    }

    iframeWin.focus();
    iframeWin.print();
    setTimeout(cleanup, 60_000);
  };

  void waitAndPrint();
}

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
    <article className="cxr-print-report hidden print:block w-full bg-white text-[#1e2124]">
      {/* 1. Formal A4 Header */}
      <header className="break-inside-avoid border-b-2 border-[#1e2124] pb-3">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 caption-mono text-[8.5pt] font-semibold uppercase tracking-wider text-[#2b5945]">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#2b5945]" />
              Laporan Hasil Penapisan Awal Radiografi Toraks (CXR)
            </div>
            <h1 className="mt-0.5 text-[14pt] font-bold leading-tight tracking-[-0.02em] text-[#1e2124]">
              Sistem Klasifikasi CNN 3 Kelas &amp; Visualisasi Grad-CAM
            </h1>
            <p className="mt-0.5 text-[8.5pt] text-[#767676]">
              Mode Analisis:{' '}
              <strong className="text-[#1e2124]">
                {isCompare
                  ? 'Komparasi 3 Arsitektur (VGG-16, ResNet-50, MobileNetV2)'
                  : `Model Tunggal (${singleResult?.model_name ?? ''})`}
              </strong>{' '}
              · Device {data.device.toUpperCase()}
            </p>
          </div>

          <div className="shrink-0 text-right font-mono tabular-nums text-[8pt] leading-snug text-[#767676]">
            <div>
              Kode Kasus:{' '}
              <strong className="text-[#1e2124]">{caseCode || '—'}</strong>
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
      <section className="mt-3.5 break-inside-avoid rounded-[2px] border border-[#aaaaaa] bg-[#f7f7f7] p-3.5">
        <div className="flex items-center justify-between gap-4 border-b border-[#aaaaaa] pb-2.5">
          <div>
            <div className="caption-mono text-[8pt] font-semibold uppercase tracking-wider text-[#767676]">
              {isCompare ? 'Status Konsensus Antar-Model' : 'Status Indikasi Kelas'}
            </div>
            <div className="mt-1 flex items-center gap-2">
              {primaryClass ? (
                <span
                  className={`inline-block rounded-[2px] border px-2.5 py-0.5 text-[10pt] font-bold ${PRINT_BADGE_STYLES[primaryClass]}`}
                >
                  {primaryClass}
                </span>
              ) : (
                <span className="inline-block rounded-[2px] border border-[#ff4136] bg-white px-2.5 py-0.5 text-[10pt] font-bold text-[#ff4136]">
                  Prediksi Berbeda Antar-Model
                </span>
              )}
              {isCompare && consensus && (
                <span className="text-[8.5pt] font-medium text-[#767676]">
                  ({consensus.agreement_count}/{consensus.total_models} model sepakat)
                </span>
              )}
            </div>
          </div>

          {primaryConfidence !== null && (
            <div className="text-right">
              <div className="text-[8pt] text-[#767676]">
                {isCompare ? 'Keyakinan Tertinggi' : 'Tingkat Keyakinan'}
              </div>
              <div className="font-mono tabular-nums text-[16pt] font-bold text-[#1e2124]">
                {formatDecimalId(primaryConfidence, 2)}%
              </div>
            </div>
          )}
        </div>

        {layman && (
          <div className="mt-2.5 space-y-1.5 text-[8.5pt] leading-relaxed text-[#333333]">
            <div className="font-semibold text-[#1e2124]">{layman.title}</div>
            <p>
              {isCompare && consensus ? `${consensus.summary} ` : ''}
              {layman.explanation} {layman.confidence_note}
            </p>
            <p className="rounded-[2px] border border-[#aaaaaa] bg-white px-2.5 py-1.5 text-[8pt] text-[#1e2124]">
              <strong>Saran Langkah Lanjut:</strong> {layman.next_step}
            </p>
          </div>
        )}
      </section>

      {/* 3. Visualisasi Citra CXR Asli & Overlay Grad-CAM */}
      <section className="mt-3.5 break-inside-avoid">
        <div className="mb-1.5 flex items-center justify-between caption-mono text-[8.5pt] font-semibold uppercase tracking-wider text-[#1e2124]">
          <span>Visualisasi Citra CXR Asli &amp; Peta Aktivasi Grad-CAM</span>
          <span className="font-mono font-normal text-[#767676]">Resolusi Masukan 224 × 224 RGB</span>
        </div>

        <div
          className={`grid gap-2.5 ${
            isCompare ? 'grid-cols-4' : 'grid-cols-2'
          }`}
        >
          <div className="overflow-hidden rounded-[2px] border border-[#aaaaaa] bg-[#0d0f11]">
            <div className="border-b border-[#333333] bg-[#14171a] px-2 py-1 font-mono text-[7.5pt] font-semibold text-white">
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
              className="overflow-hidden rounded-[2px] border border-[#aaaaaa] bg-[#0d0f11]"
            >
              <div className="flex items-center justify-between gap-1 border-b border-[#333333] bg-[#14171a] px-2 py-1 font-mono text-[7.5pt] text-white">
                <span className="truncate font-semibold">{item.model_name}</span>
                <span className="shrink-0 tabular-nums text-[#aaaaaa]">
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
              <div className="border-t border-[#333333] bg-[#14171a] px-2 py-0.5 font-mono text-[7pt] text-[#aaaaaa]">
                {item.predicted_class} · {item.target_layer}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-1.5 flex items-center gap-2 text-[7.5pt] text-[#767676]">
          <span className="shrink-0 font-mono">Rendah (0,00 · Biru)</span>
          <div className="jet-colormap-bar h-2 flex-1 rounded-[2px] border border-[#aaaaaa]" />
          <span className="shrink-0 font-mono">Tinggi (1,00 · Merah)</span>
        </div>
      </section>

      {/* 4. Tabel Perbandingan & Probabilitas Softmax (100% Fit A4 Portrait, Zero Clipping) */}
      <section className="mt-3.5 break-inside-avoid">
        <div className="mb-1.5 caption-mono text-[8.5pt] font-semibold uppercase tracking-wider text-[#1e2124]">
          Tabel Probabilitas Softmax &amp; Metrik Komputasi Arsitektur
        </div>

        <table className="w-full table-fixed border-collapse border border-[#aaaaaa] text-[8.5pt]">
          <thead>
            <tr className="bg-[#f7f7f7] text-left caption-mono text-[7.5pt] font-semibold uppercase text-[#333333]">
              <th className="w-[18%] border border-[#aaaaaa] px-1.5 py-1.5 break-words">
                Arsitektur
              </th>
              <th className="w-[13%] border border-[#aaaaaa] px-1.5 py-1.5 break-words">
                Prediksi
              </th>
              <th className="w-[10%] border border-[#aaaaaa] px-1.5 py-1.5 text-right break-words">
                Normal
              </th>
              <th className="w-[11%] border border-[#aaaaaa] px-1.5 py-1.5 text-right break-words">
                Pneumonia
              </th>
              <th className="w-[10%] border border-[#aaaaaa] px-1.5 py-1.5 text-right break-words">
                TB
              </th>
              <th className="w-[13%] border border-[#aaaaaa] px-1.5 py-1.5 text-right break-words">
                Latensi
              </th>
              <th className="w-[12%] border border-[#aaaaaa] px-1.5 py-1.5 text-right break-words">
                Parameter
              </th>
              <th className="w-[13%] border border-[#aaaaaa] px-1.5 py-1.5 text-right break-words">
                Ukuran Bobot
              </th>
            </tr>
          </thead>
          <tbody>
            {results.map((item) => (
              <tr key={item.model_key} className="bg-white">
                <td className="border border-[#aaaaaa] px-1.5 py-1.5 break-words">
                  <div className="font-semibold text-[#1e2124]">{item.model_name}</div>
                  <div className="text-[7pt] text-[#767676]">{item.paradigm}</div>
                </td>
                <td className="border border-[#aaaaaa] px-1.5 py-1.5 break-words">
                  <span
                    className={`inline-block rounded-[2px] border px-1.5 py-0.5 text-[7.5pt] font-semibold ${PRINT_BADGE_STYLES[item.predicted_class]}`}
                  >
                    {item.predicted_class}
                  </span>
                </td>
                <td className="border border-[#aaaaaa] px-1.5 py-1.5 text-right font-mono tabular-nums break-words">
                  {formatDecimalId(item.probabilities.Normal, 2)}%
                </td>
                <td className="border border-[#aaaaaa] px-1.5 py-1.5 text-right font-mono tabular-nums break-words">
                  {formatDecimalId(item.probabilities.Pneumonia, 2)}%
                </td>
                <td className="border border-[#aaaaaa] px-1.5 py-1.5 text-right font-mono tabular-nums break-words">
                  {formatDecimalId(item.probabilities.Tuberkulosis, 2)}%
                </td>
                <td className="border border-[#aaaaaa] px-1.5 py-1.5 text-right font-mono tabular-nums font-semibold text-[#2b5945] break-words">
                  {formatDecimalId(item.latency_ms, 2)} ms
                </td>
                <td className="border border-[#aaaaaa] px-1.5 py-1.5 text-right font-mono tabular-nums break-words">
                  {formatDecimalId(item.num_parameters_millions, 2)}M
                </td>
                <td className="border border-[#aaaaaa] px-1.5 py-1.5 text-right font-mono tabular-nums break-words">
                  {formatDecimalId(item.model_size_mb, 2)} MB
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* 5. Grafik Batang Proporsional Trade-Off Efisiensi Komputasi */}
      {results.length > 1 && (
        <section className="mt-3.5 break-inside-avoid rounded-[2px] border border-[#aaaaaa] p-3">
          <div className="mb-2 caption-mono text-[8.5pt] font-semibold uppercase tracking-wider text-[#1e2124]">
            Visualisasi Trade-Off Komputasi (Kecepatan Inferensi &amp; Bobot Memori)
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Speed */}
            <div>
              <div className="mb-1.5 text-[8pt] font-semibold text-[#333333]">
                Kecepatan Inferensi (ms · lebih rendah lebih cepat)
              </div>
              <div className="space-y-1.5">
                {sortedBySpeed.map((item) => {
                  const isFast = item.model_key === fastest.model_key;
                  const pct = Math.max(6, (item.latency_ms / maxLatency) * 100);
                  return (
                    <div key={item.model_key} className="text-[7.5pt]">
                      <div className="mb-0.5 flex justify-between">
                        <span className={isFast ? 'font-bold text-[#2b5945]' : 'text-[#333333]'}>
                          {item.model_name}
                          {isFast ? ' (Tercepat)' : ''}
                        </span>
                        <span className="font-mono tabular-nums font-semibold">
                          {formatDecimalId(item.latency_ms, 2)} ms
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#e5e5e5]">
                        <div
                          className={`h-full rounded-[2px] ${isFast ? 'bg-[#2b5945]' : 'bg-[#aaaaaa]'}`}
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
              <div className="mb-1.5 text-[8pt] font-semibold text-[#333333]">
                Bobot Memori (MB) &amp; Parameter
              </div>
              <div className="space-y-1.5">
                {sortedByMemory.map((item) => {
                  const isLight = item.model_key === lightest.model_key;
                  const pct = Math.max(3, (item.model_size_mb / maxSizeMb) * 100);
                  return (
                    <div key={item.model_key} className="text-[7.5pt]">
                      <div className="mb-0.5 flex justify-between">
                        <span className={isLight ? 'font-bold text-[#1e2124]' : 'text-[#333333]'}>
                          {item.model_name}
                          {isLight ? ' (Paling Ringan)' : ''}
                        </span>
                        <span className="font-mono tabular-nums font-semibold">
                          {formatDecimalId(item.model_size_mb, 2)} MB (
                          {formatDecimalId(item.num_parameters_millions, 2)}M)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#e5e5e5]">
                        <div
                          className={`h-full rounded-[2px] ${isLight ? 'bg-[#1e2124]' : 'bg-[#aaaaaa]'}`}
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
          <div className="rounded-[2px] border border-[#aaaaaa] bg-[#f7f7f7] p-2.5 text-[8pt]">
            <div className="caption-mono font-semibold uppercase tracking-wide text-[#333333]">
              Catatan Klinis Kasus
            </div>
            <p className="mt-0.5 whitespace-pre-wrap text-[#1e2124]">{notes.trim()}</p>
          </div>
        )}

        <div className="flex items-start gap-2 rounded-[2px] border border-[#aaaaaa] bg-[#f7f7f7] p-2.5 text-[8pt] leading-relaxed text-[#333333]">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2b5945]" strokeWidth={1.75} />
          <p>
            <strong className="text-[#1e2124]">Disclaimer Medis Resmi: </strong>
            {data.disclaimer}
          </p>
        </div>
      </footer>
    </article>
  );
}
