export function DisclaimerBanner() {
  return (
    <div
      role="note"
      aria-label="Disclaimer Medis"
      className="flex items-start justify-between gap-3 rounded-[2px] border-y border-[#d4d4d4] bg-[#f7f7f7] px-3.5 py-2 text-[11px] leading-snug text-[#767676] dark:border-white/15 dark:bg-[#181a1e] dark:text-[#aaaaaa] lg:items-center"
    >
      <div className="flex items-start gap-2 lg:items-center">
        <span
          aria-hidden="true"
          className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#2b5945] dark:bg-[#5eb88e] lg:mt-0"
        />
        <p className="lg:truncate">
          <span className="caption-mono mr-2 text-[10px] font-semibold uppercase text-[#1e2124] dark:text-white">
            DISCLAIMER MEDIS
          </span>
          Sistem ini hanya alat bantu penapisan awal (<em>second opinion</em>) penelitian dan tidak
          menggantikan diagnosis klinis dokter spesialis radiologi.
        </p>
      </div>
      <span className="caption-mono hidden shrink-0 text-[10px] uppercase text-[#aaaaaa] dark:text-[#767676] xl:inline">
        PROTOTIPE SKRIPSI · NON-DIAGNOSTIK
      </span>
    </div>
  );
}
