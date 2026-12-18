export function DisclaimerBanner() {
  return (
    <div
      role="note"
      aria-label="Disclaimer Medis"
      className="flex items-start justify-between gap-3 rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] px-3.5 py-2 text-[11px] leading-snug text-[#596870] dark:border-[#c8a86b]/25 dark:bg-[#0e171e] dark:text-[#8fa3ad] lg:items-center"
    >
      <div className="flex items-start gap-2 lg:items-center">
        <span
          aria-hidden="true"
          className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6] dark:shadow-[0_0_8px_rgba(91,244,230,0.75)] lg:mt-0"
        />
        <p className="lg:truncate">
          <span className="caption-mono mr-2 text-[10px] font-semibold uppercase text-[#16242d] dark:text-[#e9dfc8]">
            DISCLAIMER MEDIS
          </span>
          Sistem ini hanya alat bantu penapisan awal (<em>second opinion</em>) penelitian dan tidak
          menggantikan diagnosis klinis dokter spesialis radiologi.
        </p>
      </div>
      <span className="caption-mono hidden shrink-0 text-[10px] uppercase text-[#7a6d55] dark:text-[#c8a86b]/80 xl:inline">
        PROTOTIPE SKRIPSI · NON-DIAGNOSTIK
      </span>
    </div>
  );
}
