import { useEffect } from 'react';
import { X } from 'lucide-react';
import { formatDecimalId, MODEL_SELECT_ORDER, type HealthResponse } from '../types';

interface ArchitectureModalProps {
  open: boolean;
  onClose: () => void;
  health: HealthResponse | null;
}

export function ArchitectureModal({ open, onClose, health }: ArchitectureModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/70 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spec-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-200/90 bg-white shadow-[0_12px_36px_rgba(15,23,42,0.16)] dark:border-[#1E293B] dark:bg-[#0F172A]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-[#1E293B]">
          <div>
            <h2
              id="spec-modal-title"
              className="text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
            >
              Spesifikasi Teknis 3 Arsitektur CNN (Bab III)
            </h2>
            <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
              Ringkasan paradigma transfer learning, lapisan klasifikasi, target layer Grad-CAM, dan
              bobot terpasang
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F1F5F9]"
            aria-label="Tutup jendela spesifikasi"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="divide-y divide-slate-200/80 text-xs text-[#475569] dark:divide-[#1E293B] dark:text-[#94A3B8]">
          <section className="px-5 py-4 leading-relaxed">
            <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#0F172A] dark:text-[#F1F5F9]">
              Konteks Pelatihan &amp; Evaluasi Statistik
            </h3>
            <p>
              Ketiga arsitektur CNN dilatih menggunakan skema <em>transfer learning</em>{' '}
              <em>end-to-end</em> (<em>two-stage fine-tuning</em>) pada{' '}
              <span className="font-mono tabular-nums font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                4.401
              </span>{' '}
              citra CXR digital frontal (AP/PA) seimbang dari dataset RSNA, TBX11K, dan TB Chest
              X-Ray Database untuk klasifikasi 3 kelas (Normal, Pneumonia, Tuberkulosis). Uji
              statistik McNemar menunjukkan performa klasifikasi ketiga arsitektur setara secara
              statistik (<span className="font-mono tabular-nums">p &gt; 0,05</span>), sehingga
              efisiensi komputasi dan audit visual Grad-CAM menjadi pembeda utama.
            </p>
          </section>

          <section className="px-5 py-4">
            <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F172A] dark:text-[#F1F5F9]">
              Tabel Perbandingan Spesifikasi Arsitektur
            </h3>
            <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-[#1E293B]">
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <thead className="border-b border-slate-200/80 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
                  <tr>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Arsitektur</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Paradigma</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Lapisan Klasifikasi</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Target Layer Grad-CAM</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Parameter</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Ukuran Bobot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                  {MODEL_SELECT_ORDER.map((spec) => {
                    const live = health?.models?.[spec.key];
                    return (
                      <tr
                        key={spec.key}
                        className="align-top transition-colors hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40"
                      >
                        <td className="whitespace-nowrap px-3.5 py-3">
                          <div className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            <span>{spec.displayName}</span>
                            {spec.isDefault && (
                              <span className="rounded border border-[#0D9488]/30 bg-[#0D9488]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#0D9488] dark:text-teal-300">
                                Default
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">
                            {spec.weightFile}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-[#475569] dark:text-[#94A3B8]">
                          {spec.paradigm}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-[#0F172A] dark:text-[#F1F5F9]">
                          {spec.classifierHead}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="whitespace-nowrap font-mono text-[11px] font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                            {spec.targetLayer}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                            {spec.targetLayerNote}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                          {live?.num_parameters_millions != null
                            ? `${formatDecimalId(live.num_parameters_millions, 2)} Juta`
                            : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right font-mono tabular-nums font-medium text-[#0F4C81] dark:text-teal-300">
                          {live?.size_mb != null ? `${formatDecimalId(live.size_mb, 2)} MB` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="px-5 py-4">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#0F172A] dark:text-[#F1F5F9]">
              Pipeline Pra-pemrosesan Inferensi (Tanpa Augmentasi / Cropping)
            </h3>
            <ol className="list-inside list-decimal space-y-1 text-xs leading-relaxed">
              <li>
                Konversi citra masukan (<span className="font-mono">.png</span> /{' '}
                <span className="font-mono">.jpg</span>) ke 3 kanal RGB (
                <span className="font-mono text-[#0F172A] dark:text-[#F1F5F9]">
                  image.convert(&quot;RGB&quot;)
                </span>
                ).
              </li>
              <li>
                Resize langsung ke{' '}
                <span className="font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                  224 × 224
                </span>{' '}
                piksel.
              </li>
              <li>
                Konversi ke tensor skala{' '}
                <span className="font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                  [0, 1]
                </span>{' '}
                (<span className="font-mono text-[#0F172A] dark:text-[#F1F5F9]">ToTensor()</span>).
              </li>
              <li>
                Normalisasi ImageNet:{' '}
                <span className="font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                  mean = [0,485; 0,456; 0,406]
                </span>
                ,{' '}
                <span className="font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                  std = [0,229; 0,224; 0,225]
                </span>
                .
              </li>
            </ol>
          </section>
        </div>

        <div className="flex justify-end border-t border-slate-200/80 bg-[#F8FAFC] px-5 py-3 dark:border-[#1E293B] dark:bg-[#070B14]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg bg-[#0F4C81] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#0B3A63]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
