import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Download, Menu, Moon, Search, Sun, X } from 'lucide-react';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { useTheme } from '../hooks/useTheme';
import { cn } from '../utils/cn';
import { CommandPalette } from './CommandPalette';
import { Logo } from './Logo';

const NAV_LINKS = [
  { to: '/tools', label: 'All Tools' },
  { to: '/tools?category=pdf', label: 'PDF' },
  { to: '/tools?category=image', label: 'Image' },
  { to: '/tools?category=utilities', label: 'Utilities' },
  { to: '/tools?category=ai', label: 'AI Studio' },
  { to: '/batch', label: 'Batch' },
  { to: '/about', label: 'About' },
];

export const Navbar: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const { canInstall, promptInstall } = useInstallPrompt();
  const [open, setOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-zinc-200/80 bg-[#fafaf9]/85 backdrop-blur-xl dark:border-white/[0.07] dark:bg-carbon-950/80">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link to="/" className="shrink-0" onClick={() => setOpen(false)}>
              <Logo />
            </Link>

            <nav className="hidden items-center gap-0.5 lg:flex">
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.label}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-all duration-200 ease-bounce hover:-translate-y-0.5 hover:scale-[1.03] active:scale-95',
                      isActive && !item.to.includes('?')
                        ? 'bg-zinc-200/75 text-zinc-950 dark:bg-white/[0.09] dark:text-white'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-zinc-100',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden h-9 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-500 shadow-sm hover:border-zinc-300 hover:text-zinc-900 sm:inline-flex dark:border-white/[0.1] dark:bg-carbon-900 dark:text-zinc-400 dark:hover:border-white/[0.2] dark:hover:text-zinc-100"
              aria-label="Open quick command search"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Quick find…</span>
              <kbd className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-zinc-400">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 shadow-sm hover:border-zinc-300 hover:text-zinc-950 dark:border-white/[0.1] dark:bg-carbon-900 dark:text-zinc-300 dark:hover:border-white/[0.2] dark:hover:text-white"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
            </button>

            {canInstall && (
              <button
                type="button"
                onClick={promptInstall}
                className="hidden btn-accent !px-3 !py-2 text-xs md:inline-flex"
                title="Install FileNest as an app"
              >
                <Download className="h-3.5 w-3.5" />
                Install
              </button>
            )}

            <Link to="/dashboard" className="hidden btn-secondary !px-3.5 !py-2 text-xs sm:inline-flex">
              Dashboard
            </Link>

            <Link to="/tools" className="hidden btn-primary !px-4 !py-2 text-xs sm:inline-flex">
              Open Studio
            </Link>

            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 lg:hidden dark:border-white/[0.1] dark:bg-carbon-900 dark:text-zinc-200"
              aria-label="Toggle navigation menu"
            >
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {open && (
          <div className="border-t border-zinc-200 bg-white px-4 pb-4 pt-2 lg:hidden dark:border-white/[0.08] dark:bg-carbon-950">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setPaletteOpen(true);
              }}
              className="mb-2 flex w-full items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-500 dark:border-white/[0.08] dark:bg-carbon-900 dark:text-zinc-400"
            >
              <Search className="h-4 w-4" /> Search all tools…
            </button>
            <nav className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.05]"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                to="/dashboard"
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.05]"
              >
                Dashboard
              </Link>
              <Link to="/tools" onClick={() => setOpen(false)} className="btn-primary mt-2 w-full">
                Open Studio
              </Link>
            </nav>
          </div>
        )}
      </header>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
};
