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
      className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-[#162731]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spec-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-[2px] border border-[#c5b694] bg-[#fbf9f4] dark:border-[#c8a86b]/30 dark:bg-[#101a21]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#c5b694] px-5 py-4 dark:border-[#c8a86b]/20">
          <div>
            <h2
              id="spec-modal-title"
              className="text-base font-semibold tracking-[-0.02em] text-[#16242d] dark:text-[#edf3f5]"
            >
              Spesifikasi Teknis 3 Arsitektur CNN (Bab III)
            </h2>
            <p className="mt-0.5 text-xs text-[#596870] dark:text-[#8fa3ad]">
              Ringkasan paradigma transfer learning, lapisan klasifikasi, target layer Grad-CAM, dan
              bobot terpasang
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] text-[#596870] transition-colors hover:bg-[#f3eee2] hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:bg-[#15232d] dark:hover:text-white"
            aria-label="Tutup jendela spesifikasi"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="divide-y divide-[#c5b694] text-xs text-[#596870] dark:divide-[#c8a86b]/20 dark:text-[#8fa3ad]">
          <section className="px-5 py-4 leading-relaxed">
            <h3 className="mb-1 caption-mono text-[11px] font-semibold uppercase tracking-wider text-[#16242d] dark:text-[#edf3f5]">
              Konteks Pelatihan &amp; Evaluasi Statistik
            </h3>
            <p>
              Ketiga arsitektur CNN dilatih menggunakan skema <em>transfer learning</em>{' '}
              <em>end-to-end</em> (<em>two-stage fine-tuning</em>) pada{' '}
              <span className="font-mono tabular-nums font-medium text-[#16242d] dark:text-[#edf3f5]">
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
            <h3 className="mb-2.5 caption-mono text-[11px] font-semibold uppercase tracking-wider text-[#16242d] dark:text-[#edf3f5]">
              Tabel Perbandingan Spesifikasi Arsitektur
            </h3>
            <div className="overflow-x-auto rounded-[2px] border border-[#c5b694] dark:border-[#c8a86b]/20">
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <thead className="border-b border-[#c5b694] bg-[#f3eee2] caption-mono text-[11px] font-semibold uppercase tracking-wide text-[#596870] dark:border-[#c8a86b]/20 dark:bg-[#0c141a] dark:text-[#8fa3ad]">
                  <tr>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Arsitektur</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Paradigma</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Lapisan Klasifikasi</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5">Target Layer Grad-CAM</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Parameter</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Ukuran Bobot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#c5b694]/50 bg-[#fbf9f4] dark:divide-[#c8a86b]/15 dark:bg-[#101a21]">
                  {MODEL_SELECT_ORDER.map((spec) => {
                    const live = health?.models?.[spec.key];
                    return (
                      <tr
                        key={spec.key}
                        className="align-top transition-colors hover:bg-[#f3eee2] dark:hover:bg-[#15232d]"
                      >
                        <td className="whitespace-nowrap px-3.5 py-3">
                          <div className="flex items-center gap-1.5 font-semibold text-[#16242d] dark:text-[#edf3f5]">
                            <span>{spec.displayName}</span>
                            {spec.isDefault && (
                              <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#2b5945] bg-[#f3eee2] px-1.5 py-0.5 text-[10px] font-medium text-[#2b5945] dark:border-[#5bf4e6]/70 dark:bg-[#15232d] dark:text-[#5bf4e6]">
                                Default
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                            {spec.weightFile}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-[#596870] dark:text-[#8fa3ad]">
                          {spec.paradigm}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-[#16242d] dark:text-[#edf3f5]">
                          {spec.classifierHead}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="whitespace-nowrap font-mono text-[11px] font-medium text-[#16242d] dark:text-[#edf3f5]">
                            {spec.targetLayer}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                            {spec.targetLayerNote}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right font-mono tabular-nums text-[#16242d] dark:text-[#edf3f5]">
                          {live?.num_parameters_millions != null
                            ? `${formatDecimalId(live.num_parameters_millions, 2)} Juta`
                            : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right font-mono tabular-nums font-medium text-[#16242d] dark:text-[#edf3f5]">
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
            <h3 className="mb-2 caption-mono text-[11px] font-semibold uppercase tracking-wider text-[#16242d] dark:text-[#edf3f5]">
              Pipeline Pra-pemrosesan Inferensi (Tanpa Augmentasi / Cropping)
            </h3>
            <ol className="list-inside list-decimal space-y-1 text-xs leading-relaxed">
              <li>
                Konversi citra masukan (<span className="font-mono">.png</span> /{' '}
                <span className="font-mono">.jpg</span>) ke 3 kanal RGB (
                <span className="font-mono text-[#16242d] dark:text-[#edf3f5]">
                  image.convert(&quot;RGB&quot;)
                </span>
                ).
              </li>
              <li>
                Resize langsung ke{' '}
                <span className="font-mono tabular-nums text-[#16242d] dark:text-[#edf3f5]">
                  224 × 224
                </span>{' '}
                piksel.
              </li>
              <li>
                Konversi ke tensor skala{' '}
                <span className="font-mono tabular-nums text-[#16242d] dark:text-[#edf3f5]">
                  [0, 1]
                </span>{' '}
                (<span className="font-mono text-[#16242d] dark:text-[#edf3f5]">ToTensor()</span>).
              </li>
              <li>
                Normalisasi ImageNet:{' '}
                <span className="font-mono tabular-nums text-[#16242d] dark:text-[#edf3f5]">
                  mean = [0,485; 0,456; 0,406]
                </span>
                ,{' '}
                <span className="font-mono tabular-nums text-[#16242d] dark:text-[#edf3f5]">
                  std = [0,229; 0,224; 0,225]
                </span>
                .
              </li>
            </ol>
          </section>
        </div>

        <div className="flex justify-end border-t border-[#c5b694] bg-[#f3eee2] px-5 py-3 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-[4px] bg-[#162731] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
