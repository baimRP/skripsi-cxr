import { Clock, HardDrive } from 'lucide-react';
import { formatDecimalId, type ModelPrediction } from '../types';

interface TradeOffPanelProps {
  results: ModelPrediction[];
}

export function TradeOffPanel({ results }: TradeOffPanelProps) {
  if (results.length < 2) return null;

  const maxLatency = Math.max(...results.map((r) => r.latency_ms), 1);
  const minLatency = Math.min(...results.map((r) => r.latency_ms));
  const fastestModel = results.reduce((best, cur) =>
    cur.latency_ms < best.latency_ms ? cur : best
  );
  const slowestModel = results.reduce((worst, cur) =>
    cur.latency_ms > worst.latency_ms ? cur : worst
  );
  const speedupRatio = minLatency > 0 ? slowestModel.latency_ms / minLatency : 1;

  const maxSizeMb = Math.max(...results.map((r) => r.model_size_mb), 1);
  const lightestModel = results.reduce((best, cur) =>
    cur.model_size_mb < best.model_size_mb ? cur : best
  );
  const heaviestModel = results.reduce((worst, cur) =>
    cur.model_size_mb > worst.model_size_mb ? cur : worst
  );
  const sizeRatio =
    lightestModel.model_size_mb > 0
      ? heaviestModel.model_size_mb / lightestModel.model_size_mb
      : 1;

  const bySpeed = [...results].sort((a, b) => a.latency_ms - b.latency_ms);
  const byMemory = [...results].sort((a, b) => a.model_size_mb - b.model_size_mb);

  return (
    <div className="mb-5 overflow-hidden rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c3] px-3.5 py-2.5 dark:border-[#c8a86b]/20">
        <span className="caption-mono flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#16242d] dark:text-[#edf3f5]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
          <span>TRADE-OFF EFISIENSI KOMPUTASI</span>
        </span>
        <span className="whitespace-nowrap font-mono tabular-nums text-[11px] text-[#596870] dark:text-[#8fa3ad]">
          {fastestModel.model_name} {formatDecimalId(speedupRatio, 1)}× lebih cepat ·{' '}
          {formatDecimalId(sizeRatio, 1)}× lebih ringan dari {heaviestModel.model_name}
        </span>
      </div>

      <div className="grid grid-cols-1 divide-y divide-[#dfd6c3] dark:divide-[#c8a86b]/20 md:grid-cols-2 md:divide-x md:divide-y-0">
        {/* Column 1: Inference Speed (ms) */}
        <div className="p-3.5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#16242d] dark:text-[#edf3f5]">
              <Clock className="h-3.5 w-3.5 text-[#596870] dark:text-[#8fa3ad]" strokeWidth={1.75} />
              <span>Kecepatan Inferensi (ms)</span>
            </div>
            <span className="whitespace-nowrap text-[10px] text-[#596870] dark:text-[#8fa3ad]">
              Lebih rendah lebih cepat
            </span>
          </div>

          <div className="space-y-3">
            {bySpeed.map((item) => {
              const isFastest = item.model_key === fastestModel.model_key;
              const widthPct = Math.max(6, (item.latency_ms / maxLatency) * 100);
              return (
                <div key={item.model_key}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`truncate ${
                          isFastest
                            ? 'font-semibold text-[#16242d] dark:text-[#edf3f5]'
                            : 'text-[#596870] dark:text-[#8fa3ad]'
                        }`}
                      >
                        {item.model_name}
                      </span>
                      {isFastest && (
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[2px] border border-[#c5b694]/70 bg-[#fbf9f4] px-1.5 py-0.2 text-[10px] font-semibold text-[#16242d] dark:border-[#c8a86b]/40 dark:bg-[#15232d] dark:text-[#edf3f5]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
                          Tercepat
                        </span>
                      )}
                    </div>
                    <span
                      className={`shrink-0 whitespace-nowrap font-mono tabular-nums ${
                        isFastest
                          ? 'font-semibold text-[#16242d] dark:text-[#edf3f5]'
                          : 'text-[#596870] dark:text-[#8fa3ad]'
                      }`}
                    >
                      {formatDecimalId(item.latency_ms, 2)} ms
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#e4dccb] dark:bg-white/10">
                    <div
                      className={`h-full transition-all duration-500 ease-out ${
                        isFastest
                          ? 'bg-[#162731] dark:bg-white'
                          : 'bg-[#aaaaaa] dark:bg-white/30'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Column 2: Memory Footprint (MB) & Parameters */}
        <div className="p-3.5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#16242d] dark:text-[#edf3f5]">
              <HardDrive
                className="h-3.5 w-3.5 text-[#596870] dark:text-[#8fa3ad]"
                strokeWidth={1.75}
              />
              <span>Bobot Memori (MB) &amp; Parameter</span>
            </div>
            <span className="whitespace-nowrap text-[10px] text-[#596870] dark:text-[#8fa3ad]">
              Skala proporsional
            </span>
          </div>

          <div className="space-y-3">
            {byMemory.map((item) => {
              const isLightest = item.model_key === lightestModel.model_key;
              const widthPct = Math.max(2.5, (item.model_size_mb / maxSizeMb) * 100);
              return (
                <div key={item.model_key}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`truncate ${
                          isLightest
                            ? 'font-semibold text-[#16242d] dark:text-[#edf3f5]'
                            : 'text-[#596870] dark:text-[#8fa3ad]'
                        }`}
                      >
                        {item.model_name}
                      </span>
                      {isLightest && (
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[2px] border border-[#c5b694]/70 bg-[#fbf9f4] px-1.5 py-0.2 text-[10px] font-semibold text-[#16242d] dark:border-[#c8a86b]/40 dark:bg-[#15232d] dark:text-[#edf3f5]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
                          Paling Ringan
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-[11px] text-[#16242d] dark:text-[#edf3f5]">
                      <strong className="font-semibold">
                        {formatDecimalId(item.model_size_mb, 2)} MB
                      </strong>
                      <span className="ml-1.5 text-[#596870] dark:text-[#8fa3ad]">
                        ({formatDecimalId(item.num_parameters_millions, 2)}M)
                      </span>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#e4dccb] dark:bg-white/10">
                    <div
                      className={`h-full transition-all duration-500 ease-out ${
                        isLightest
                          ? 'bg-[#162731] dark:bg-white'
                          : 'bg-[#aaaaaa] dark:bg-white/30'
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
    </div>
  );
}
