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
 * Website brand logo ("The Lungs · Respiratio" Tarot emblem).
 * Sized with vertical tarot proportions (~2:3) so the artwork renders cleanly without cropping.
 */
export function BrandChevronMark({ className = 'h-10 w-[27px]' }: { className?: string }) {
  return (
    <img
      src="/logo-the-lungs.jpg"
      alt="Logo Penapisan CXR — The Lungs"
      className={`${className} cxr-logo-adaptive shrink-0 rounded-[2px] border border-[#c5b694] object-cover dark:border-[#c8a86b]/55 dark:shadow-[0_0_12px_rgba(91,244,230,0.28)]`}
    />
  );
}

export function Navbar({ onOpenSpecModal }: NavbarProps) {
  const { user, theme, toggleTheme, logout } = useAuth();

  return (
    <header className="print:hidden sticky top-0 z-40 border-b border-[#dfd6c3] bg-[#fbf9f4]/95 text-[#16242d] backdrop-blur-sm transition-colors duration-200 dark:border-[#c8a86b]/25 dark:bg-[#0d151b]/95 dark:text-[#edf3f5]">
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Left: Brand Logo + Wordmark + Primary Nav */}
          <div className="flex min-w-0 items-center gap-7">
            <NavLink to="/analisis" className="group flex min-w-0 items-center gap-2.5">
              <BrandChevronMark className="h-10 w-[27px]" />
              <div className="min-w-0">
                <div className="truncate text-[15px] font-semibold tracking-[-0.02em] text-[#16242d] dark:text-[#e9dfc8]">
                  Penapisan CXR
                </div>
                <div className="caption-mono hidden truncate text-[10px] uppercase text-[#7a6d55] dark:text-[#5bf4e6]/80 xl:block">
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
                        ? 'bg-[#f3eee2] text-[#16242d] ring-1 ring-[#c5b694] dark:bg-[#15232d] dark:text-[#e9dfc8] dark:ring-[#c8a86b]/45'
                        : 'text-[#596870] hover:bg-[#f3eee2] hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:bg-[#132029] dark:hover:text-[#edf3f5]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          isActive
                            ? 'bg-[#2b5945] dark:bg-[#5bf4e6] dark:shadow-[0_0_8px_rgba(91,244,230,0.8)]'
                            : 'bg-[#c5b694]/70 dark:bg-[#c8a86b]/30'
                        }`}
                      />
                      <span>{item.label}</span>
                      <span className="font-mono text-[10px] text-[#7a6d55] dark:text-[#c8a86b]/65">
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
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-3 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10"
              title="Spesifikasi Teknis 3 Arsitektur CNN"
            >
              <Info className="h-3.5 w-3.5 text-[#596870] dark:text-[#8fa3ad]" strokeWidth={1.75} />
              <span className="hidden lg:inline">Spesifikasi</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10"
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
              <div className="flex items-center gap-2.5 border-l border-[#dfd6c3] pl-2.5 dark:border-[#c8a86b]/20">
                {user.picture ? (
                  <img
                    src={user.picture}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 rounded-[2px] border border-[#c5b694]/70 object-cover dark:border-[#c8a86b]/30"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-[2px] bg-[#162731] text-xs font-semibold text-white dark:bg-[#e9dfc8] dark:text-[#101d25]">
                    {user.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="hidden max-w-[136px] leading-tight sm:block">
                  <div className="truncate text-xs font-medium text-[#16242d] dark:text-[#edf3f5]">
                    {user.name}
                  </div>
                  <div className="truncate font-mono text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                    {user.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-transparent text-[#596870] transition-colors hover:border-[#ff4136]/50 hover:bg-[#ff4136]/10 hover:text-[#ff4136] dark:text-[#8fa3ad] dark:hover:border-[#ff4136]/60 dark:hover:bg-[#ff4136]/15 dark:hover:text-[#ff5c52]"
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
          className="grid grid-cols-3 gap-1 border-t border-[#e8e0cf] py-2 dark:border-[#c8a86b]/20 md:hidden"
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
                      ? 'bg-[#f3eee2] text-[#16242d] ring-1 ring-[#aaaaaa] dark:bg-white/10 dark:text-[#edf3f5] dark:ring-white/30'
                      : 'text-[#596870] hover:bg-[#f3eee2] hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:bg-white/5 dark:hover:text-white'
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
