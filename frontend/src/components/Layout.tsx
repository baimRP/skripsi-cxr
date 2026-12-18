import { useCallback, useEffect, useState } from 'react';
import { Outlet, useOutletContext } from 'react-router-dom';
import { AlertTriangle, KeyRound, RefreshCw } from 'lucide-react';
import { fetchHealth } from '../api';
import { useAuth } from '../context/AuthContext';
import type { HealthResponse } from '../types';
import { ArchitectureModal } from './ArchitectureModal';
import { DisclaimerBanner } from './DisclaimerBanner';
import { Navbar } from './Navbar';

export interface AppOutletContext {
  health: HealthResponse | null;
  healthState: 'checking' | 'online' | 'offline';
  refreshHealth: () => void;
}

export function useAppLayoutContext(): AppOutletContext {
  return useOutletContext<AppOutletContext>();
}

export function Layout() {
  const { tokenExpired, isAuthLoading, refreshSession } = useAuth();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthState, setHealthState] = useState<'checking' | 'online' | 'offline'>('checking');
  const [specModalOpen, setSpecModalOpen] = useState(false);

  const checkBackendHealth = useCallback(async () => {
    setHealthState('checking');
    try {
      const data = await fetchHealth();
      setHealth(data);
      setHealthState('online');
    } catch {
      setHealth(null);
      setHealthState('offline');
    }
  }, []);

  useEffect(() => {
    void checkBackendHealth();
  }, [checkBackendHealth]);

  const isBackendDegraded =
    healthState === 'online' && health !== null && health.status !== 'ok';

  return (
    <div className="min-h-screen bg-white text-[#1e2124] dark:bg-[#1e2124] dark:text-white">
      <Navbar onOpenSpecModal={() => setSpecModalOpen(true)} />

      <main className="mx-auto max-w-[1360px] space-y-4 px-4 py-4 print:max-w-none print:space-y-0 print:p-0 sm:px-6 sm:py-5">
        <div className="print:hidden">
          <DisclaimerBanner />
        </div>

        {/* Conditional Google Token Expired Banner */}
        {tokenExpired && (
          <div
            role="alert"
            className="print:hidden flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#9a6700]/50 bg-[#f7f7f7] px-3.5 py-2.5 text-xs text-[#1e2124] dark:border-[#d99b26]/50 dark:bg-[#25292e] dark:text-white"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 shrink-0 text-[#9a6700] dark:text-[#e8ad38]" strokeWidth={1.75} />
              <span>
                Sesi akses Google Drive telah kedaluwarsa. Perbarui sesi agar histori dapat disimpan
                atau dibuka kembali tanpa kehilangan hasil kerja saat ini.
              </span>
            </div>
            <button
              type="button"
              disabled={isAuthLoading}
              onClick={() => void refreshSession()}
              className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#1e2124] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#1e1f2b] active:bg-[#2c6415] disabled:opacity-60 dark:bg-white dark:text-[#1e2124] dark:hover:bg-[#f7f7f7]"
            >
              <RefreshCw
                className={`h-3 w-3 ${isAuthLoading ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
              <span>Perbarui Sesi Google</span>
            </button>
          </div>
        )}

        {/* Conditional Backend Offline / Degraded Banner (Hidden when healthy) */}
        {(healthState === 'offline' || isBackendDegraded) && (
          <div
            role="alert"
            className={`print:hidden flex flex-wrap items-center justify-between gap-2 rounded-[2px] border px-3.5 py-2.5 text-xs ${
              healthState === 'offline'
                ? 'border-[#ff4136]/60 bg-[#f7f7f7] text-[#1e2124] dark:border-[#ff4136]/60 dark:bg-[#25292e] dark:text-white'
                : 'border-[#9a6700]/50 bg-[#f7f7f7] text-[#1e2124] dark:border-[#d99b26]/50 dark:bg-[#25292e] dark:text-white'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle
                className={`h-4 w-4 shrink-0 ${
                  healthState === 'offline'
                    ? 'text-[#ff4136]'
                    : 'text-[#9a6700] dark:text-[#e8ad38]'
                }`}
                strokeWidth={1.75}
              />
              <span>
                {healthState === 'offline'
                  ? 'Server inferensi backend FastAPI tidak terjangkau. Pastikan backend sedang berjalan sebelum memulai analisis.'
                  : `Sebagian model belum termuat pada backend (${health?.loaded_models_count ?? 0}/${health?.total_models_count ?? 3} model aktif).`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void checkBackendHealth()}
              className="inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
            >
              <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
              <span>Periksa Ulang</span>
            </button>
          </div>
        )}

        <Outlet
          context={
            {
              health,
              healthState,
              refreshHealth: () => void checkBackendHealth(),
            } satisfies AppOutletContext
          }
        />
      </main>

      <ArchitectureModal
        open={specModalOpen}
        onClose={() => setSpecModalOpen(false)}
        health={health}
      />
    </div>
  );
}
