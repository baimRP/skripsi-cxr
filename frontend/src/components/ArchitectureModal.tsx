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
      className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-[#1e2124]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spec-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-[2px] border border-[#aaaaaa] bg-white dark:border-white/20 dark:bg-[#1e2124]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#aaaaaa] px-5 py-4 dark:border-white/15">
          <div>
            <h2
              id="spec-modal-title"
              className="text-base font-semibold tracking-[-0.02em] text-[#1e2124] dark:text-white"
            >
              Spesifikasi Teknis 3 Arsitektur CNN (Bab III)
            </h2>
            <p className="mt-0.5 text-xs text-[#767676] dark:text-[#aaaaaa]">
              Ringkasan paradigma transfer learning, lapisan klasifikasi, target layer Grad-CAM, dan
              bobot terpasang
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] text-[#767676] transition-colors hover:bg-[#f7f7f7] hover:text-[#1e2124] dark:text-[#aaaaaa] dark:hover:bg-[#25292e] dark:hover:text-white"
            aria-label="Tutup jendela spesifikasi"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="divide-y divide-[#aaaaaa] text-xs text-[#767676] dark:divide-white/15 dark:text-[#aaaaaa]">
          <section className="px-5 py-4 leading-relaxed">
            <h3 className="mb-1 caption-mono text-[11px] font-semibold uppercase tracking-wider text-[#1e2124] dark:text-white">
              Konteks Pelatihan &amp; Evaluasi Statistik
            </h3>
            <p>
              Ketiga arsitektur CNN dilatih menggunakan skema <em>transfer learning</em>{' '}
              <em>end-to-end</em> (<em>two-stage fine-tuning</em>) pada{' '}
              <span className="font-mono tabular-nums font-medium text-[#1e2124] dark:text-white">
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
            <h3 className="mb-2.5 caption-mono text-[11px] font-semibold uppercase tracking-wider text-[#1e2124] dark:text-white">
              Tabel Perbandingan Spesifikasi Arsitektur
            </h3>
            <div className="overflow-x-auto rounded-[2px] border border-[#aaaaaa] dark:border-white/15">
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <thead className="border-b border-[#aaaaaa] bg-[#f7f7f7] caption-mono text-[11px] font-semibold uppercase tracking-wide text-[#767676] dark:border-white/15 dark:bg-[#181a1e] dark:text-[#aaaaaa]">
                  <tr>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Arsitektur</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Paradigma</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Lapisan Klasifikasi</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Target Layer Grad-CAM</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Parameter</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Ukuran Bobot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#aaaaaa]/50 bg-white dark:divide-white/10 dark:bg-[#1e2124]">
                  {MODEL_SELECT_ORDER.map((spec) => {
                    const live = health?.models?.[spec.key];
                    return (
                      <tr
                        key={spec.key}
                        className="align-top transition-colors hover:bg-[#f7f7f7] dark:hover:bg-[#25292e]"
                      >
                        <td className="whitespace-nowrap px-3.5 py-3">
                          <div className="flex items-center gap-1.5 font-semibold text-[#1e2124] dark:text-white">
                            <span>{spec.displayName}</span>
                            {spec.isDefault && (
                              <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#2b5945] bg-[#f7f7f7] px-1.5 py-0.5 text-[10px] font-medium text-[#2b5945] dark:border-[#5eb88e] dark:bg-[#25292e] dark:text-[#5eb88e]">
                                Default
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-[#767676] dark:text-[#aaaaaa]">
                            {spec.weightFile}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-[#767676] dark:text-[#aaaaaa]">
                          {spec.paradigm}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-[#1e2124] dark:text-white">
                          {spec.classifierHead}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="whitespace-nowrap font-mono text-[11px] font-medium text-[#1e2124] dark:text-white">
                            {spec.targetLayer}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#767676] dark:text-[#aaaaaa]">
                            {spec.targetLayerNote}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right font-mono tabular-nums text-[#1e2124] dark:text-white">
                          {live?.num_parameters_millions != null
                            ? `${formatDecimalId(live.num_parameters_millions, 2)} Juta`
                            : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right font-mono tabular-nums font-medium text-[#1e2124] dark:text-white">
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
            <h3 className="mb-2 caption-mono text-[11px] font-semibold uppercase tracking-wider text-[#1e2124] dark:text-white">
              Pipeline Pra-pemrosesan Inferensi (Tanpa Augmentasi / Cropping)
            </h3>
            <ol className="list-inside list-decimal space-y-1 text-xs leading-relaxed">
              <li>
                Konversi citra masukan (<span className="font-mono">.png</span> /{' '}
                <span className="font-mono">.jpg</span>) ke 3 kanal RGB (
                <span className="font-mono text-[#1e2124] dark:text-white">
                  image.convert(&quot;RGB&quot;)
                </span>
                ).
              </li>
              <li>
                Resize langsung ke{' '}
                <span className="font-mono tabular-nums text-[#1e2124] dark:text-white">
                  224 × 224
                </span>{' '}
                piksel.
              </li>
              <li>
                Konversi ke tensor skala{' '}
                <span className="font-mono tabular-nums text-[#1e2124] dark:text-white">
                  [0, 1]
                </span>{' '}
                (<span className="font-mono text-[#1e2124] dark:text-white">ToTensor()</span>).
              </li>
              <li>
                Normalisasi ImageNet:{' '}
                <span className="font-mono tabular-nums text-[#1e2124] dark:text-white">
                  mean = [0,485; 0,456; 0,406]
                </span>
                ,{' '}
                <span className="font-mono tabular-nums text-[#1e2124] dark:text-white">
                  std = [0,229; 0,224; 0,225]
                </span>
                .
              </li>
            </ol>
          </section>
        </div>

        <div className="flex justify-end border-t border-[#aaaaaa] bg-[#f7f7f7] px-5 py-3 dark:border-white/15 dark:bg-[#181a1e]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-[4px] bg-[#1e2124] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#333333] active:bg-[#2c6415] dark:bg-white dark:text-[#1e2124] dark:hover:bg-[#f7f7f7]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
