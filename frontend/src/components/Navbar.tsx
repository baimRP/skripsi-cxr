import { NavLink } from 'react-router-dom';
import { BarChart3, FolderClock, Info, LogOut, Moon, ScanLine, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface NavbarProps {
  onOpenSpecModal: () => void;
}

const NAV_ITEMS = [
  { to: '/analisis', label: 'Analisis CXR', index: '/0.1', icon: ScanLine },
  { to: '/riwayat', label: 'Riwayat & Dataset', index: '/0.2', icon: FolderClock },
  { to: '/ringkasan', label: 'Ringkasan', index: '/0.3', icon: BarChart3 },
];

/**
 * Stylized geometric chevron mark per DESIGN.md:
 * Forest Green (#2b5945) on light surfaces, flips to crisp white (#ffffff) on dark surfaces.
 */
export function BrandChevronMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${className} shrink-0 text-[#2b5945] dark:text-white`}
    >
      <circle cx="12" cy="8.5" r="5" stroke="currentColor" strokeWidth="2.1" />
      <path
        d="M5.5 19.5L12 15.2L18.5 19.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function Navbar({ onOpenSpecModal }: NavbarProps) {
  const { user, theme, toggleTheme, logout } = useAuth();

  return (
    <header className="print:hidden sticky top-0 z-40 border-b border-[#d4d4d4] bg-white text-[#1e2124] transition-colors duration-150 dark:border-white/15 dark:bg-[#1e2124] dark:text-white">
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Left: Brand Chevron Mark + Wordmark + Primary Nav */}
          <div className="flex min-w-0 items-center gap-7">
            <NavLink to="/analisis" className="flex min-w-0 items-center gap-2.5">
              <BrandChevronMark className="h-5 w-5" />
              <div className="min-w-0">
                <div className="truncate text-[15px] font-semibold tracking-[-0.02em] text-[#1e2124] dark:text-white">
                  Penapisan CXR
                </div>
                <div className="caption-mono hidden truncate text-[10px] uppercase text-[#767676] dark:text-[#aaaaaa] xl:block">
                  3-CNN · GRAD-CAM
                </div>
              </div>
            </NavLink>

            <nav aria-label="Navigasi Utama" className="hidden items-center gap-1 md:flex">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[4px] px-3 text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#f7f7f7] text-[#1e2124] ring-1 ring-[#aaaaaa] dark:bg-white/10 dark:text-white dark:ring-white/30'
                        : 'text-[#767676] hover:bg-[#f7f7f7] hover:text-[#1e2124] dark:text-[#aaaaaa] dark:hover:bg-white/5 dark:hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          isActive
                            ? 'bg-[#2b5945] dark:bg-[#5eb88e]'
                            : 'bg-[#aaaaaa]/50 dark:bg-white/25'
                        }`}
                      />
                      <span>{item.label}</span>
                      <span className="font-mono text-[10px] text-[#aaaaaa] dark:text-[#767676]">
                        {item.index}
                      </span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Right Controls: Spec Modal + Theme Toggle + Rectangular User Identity */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onOpenSpecModal}
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#aaaaaa] bg-white px-3 text-xs font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
              title="Spesifikasi Teknis 3 Arsitektur CNN"
            >
              <Info className="h-3.5 w-3.5 text-[#767676] dark:text-[#aaaaaa]" strokeWidth={1.75} />
              <span className="hidden lg:inline">Spesifikasi</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#aaaaaa] bg-white text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
              title={
                theme === 'light'
                  ? 'Aktifkan Mode Gelap Taktis (Dark Canvas)'
                  : 'Kembali ke Mode Terang (Light Canvas)'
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
              <div className="flex items-center gap-2.5 border-l border-[#d4d4d4] pl-2.5 dark:border-white/15">
                {user.picture ? (
                  <img
                    src={user.picture}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 rounded-[2px] border border-[#aaaaaa]/70 object-cover dark:border-white/20"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-[2px] bg-[#1e2124] text-xs font-semibold text-white dark:bg-white dark:text-[#1e2124]">
                    {user.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="hidden max-w-[136px] leading-tight sm:block">
                  <div className="truncate text-xs font-medium text-[#1e2124] dark:text-white">
                    {user.name}
                  </div>
                  <div className="truncate font-mono text-[10px] text-[#767676] dark:text-[#aaaaaa]">
                    {user.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-transparent text-[#767676] transition-colors hover:border-[#ff4136]/50 hover:bg-[#ff4136]/10 hover:text-[#ff4136] dark:text-[#aaaaaa] dark:hover:border-[#ff4136]/60 dark:hover:bg-[#ff4136]/15 dark:hover:text-[#ff5c52]"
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
          className="grid grid-cols-3 gap-1 border-t border-[#e5e5e5] py-2 dark:border-white/15 md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] px-2 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#f7f7f7] text-[#1e2124] ring-1 ring-[#aaaaaa] dark:bg-white/10 dark:text-white dark:ring-white/30'
                      : 'text-[#767676] hover:bg-[#f7f7f7] hover:text-[#1e2124] dark:text-[#aaaaaa] dark:hover:bg-white/5 dark:hover:text-white'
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
