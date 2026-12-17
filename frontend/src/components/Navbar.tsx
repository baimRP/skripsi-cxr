import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  FolderClock,
  Info,
  LogOut,
  Moon,
  ScanLine,
  Sun,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface NavbarProps {
  onOpenSpecModal: () => void;
}

const NAV_ITEMS = [
  { to: '/analisis', label: 'Analisis CXR', icon: ScanLine },
  { to: '/riwayat', label: 'Riwayat & Dataset', icon: FolderClock },
  { to: '/ringkasan', label: 'Ringkasan', icon: BarChart3 },
];

export function Navbar({ onOpenSpecModal }: NavbarProps) {
  const { user, theme, toggleTheme, logout } = useAuth();

  return (
    <header className="print:hidden sticky top-0 z-40 border-b border-slate-200/90 bg-white/90 backdrop-blur-md transition-colors duration-200 dark:border-[#1E293B] dark:bg-[#0F172A]/90">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-3">
          {/* Brand + Desktop Nav */}
          <div className="flex min-w-0 items-center gap-5">
            <NavLink to="/analisis" className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-[#0F4C81] text-white dark:border-slate-700 dark:bg-[#0F4C81]">
                <Activity className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
                  Penapisan CXR
                </div>
                <div className="hidden truncate text-[10px] text-[#475569] dark:text-[#94A3B8] xl:block">
                  Klasifikasi 3 Kelas &amp; Grad-CAM
                </div>
              </div>
            </NavLink>

            <nav aria-label="Navigasi Utama" className="hidden items-center gap-1 md:flex">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-all duration-200 ${
                        isActive
                          ? 'bg-[#0D9488]/10 text-[#0D9488] ring-1 ring-[#0D9488]/25 dark:bg-[#0D9488]/20 dark:text-teal-300 dark:ring-teal-500/30'
                          : 'text-[#475569] hover:bg-slate-100 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-slate-800/70 dark:hover:text-[#F1F5F9]'
                      }`
                    }
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {/* Right Controls: Spec Modal + Theme Toggle + User Profile */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onOpenSpecModal}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
              title="Spesifikasi Teknis 3 Arsitektur CNN"
            >
              <Info className="h-3.5 w-3.5 text-[#0F4C81] dark:text-teal-400" strokeWidth={1.75} />
              <span className="hidden lg:inline">Spesifikasi</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#475569] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-teal-300 dark:hover:border-slate-600 dark:hover:bg-slate-800/80 dark:hover:text-teal-200"
              title={
                theme === 'light'
                  ? 'Aktifkan Mode Gelap Radiologi (PACS Dark)'
                  : 'Kembali ke Mode Terang Klinis'
              }
              aria-label="Ubah tema tampilan"
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Sun className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>

            {user && (
              <div className="flex items-center gap-2 border-l border-slate-200/90 pl-2 dark:border-[#1E293B]">
                {user.picture ? (
                  <img
                    src={user.picture}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="h-7 w-7 rounded-full border border-slate-200 object-cover dark:border-slate-700"
                  />
                ) : (
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0F4C81] text-[11px] font-semibold text-white">
                    {user.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="hidden max-w-[130px] leading-tight sm:block">
                  <div className="truncate text-[11px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {user.name}
                  </div>
                  <div className="truncate text-[10px] text-[#475569] dark:text-[#94A3B8]">
                    {user.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] transition-colors hover:bg-[#FEF2F2] hover:text-[#991B1B] dark:text-[#94A3B8] dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                  title="Keluar dari akun Google"
                  aria-label="Keluar dari akun Google"
                >
                  <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile / Tablet Navigation Bar */}
        <nav
          aria-label="Navigasi Mobile"
          className="grid grid-cols-3 gap-1 border-t border-slate-200/80 py-1.5 dark:border-[#1E293B] md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#0D9488]/12 text-[#0D9488] ring-1 ring-[#0D9488]/25 dark:bg-[#0D9488]/20 dark:text-teal-300'
                      : 'text-[#475569] hover:bg-slate-100 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-slate-800/70 dark:hover:text-[#F1F5F9]'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
