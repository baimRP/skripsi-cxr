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
    <div className="min-h-screen text-[#0F172A] dark:text-[#F1F5F9]">
      <Navbar onOpenSpecModal={() => setSpecModalOpen(true)} />

      <main className="mx-auto max-w-[1200px] space-y-3 px-4 py-3 print:max-w-none print:space-y-0 print:p-0 sm:px-6 sm:py-3.5">
        <div className="print:hidden">
          <DisclaimerBanner />
        </div>

        {/* Conditional Google Token Expired Banner */}
        {tokenExpired && (
          <div
            role="alert"
            className="print:hidden flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2 text-xs text-[#92400E] dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>
                Sesi akses Google Drive telah kedaluwarsa. Perbarui sesi agar histori dapat disimpan
                atau dibuka kembali tanpa kehilangan hasil kerja saat ini.
              </span>
            </div>
            <button
              type="button"
              disabled={isAuthLoading}
              onClick={() => void refreshSession()}
              className="inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F4C81] px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#0B3A63] disabled:opacity-60"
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
            className={`print:hidden flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs ${
              healthState === 'offline'
                ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200'
                : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>
                {healthState === 'offline'
                  ? 'Server inferensi backend FastAPI tidak terjangkau. Pastikan backend sedang berjalan sebelum memulai analisis.'
                  : `Sebagian model belum termuat pada backend (${health?.loaded_models_count ?? 0}/${health?.total_models_count ?? 3} model aktif).`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void checkBackendHealth()}
              className="inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-md border border-current/25 bg-white/75 px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-white dark:bg-black/20 dark:hover:bg-black/35"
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
