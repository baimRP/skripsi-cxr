import { ShieldAlert } from 'lucide-react';

export function DisclaimerBanner() {
  return (
    <div
      role="note"
      aria-label="Disclaimer Medis"
      className="flex items-start gap-2 rounded-lg border border-slate-200/90 border-l-[3px] border-l-[#0F4C81] bg-white px-3 py-1.5 text-[11px] leading-snug text-[#475569] shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-[#1E293B] dark:border-l-[#0D9488] dark:bg-[#0F172A] dark:text-[#94A3B8] lg:items-center"
    >
      <ShieldAlert
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F4C81] dark:text-teal-400 lg:mt-0"
        strokeWidth={1.75}
      />
      <p className="lg:truncate">
        <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Disclaimer Medis: </span>
        Sistem ini hanya alat bantu penapisan awal (<em>second opinion</em>) penelitian dan tidak
        menggantikan diagnosis klinis dokter spesialis radiologi.
      </p>
    </div>
  );
}
