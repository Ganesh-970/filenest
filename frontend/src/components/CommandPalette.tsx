import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Layers, LayoutDashboard, Moon, Search, Sun, X } from 'lucide-react';
import { CATEGORY_META, TOOLS } from '../data/tools';
import { useTheme } from '../hooks/useTheme';
import { cn } from '../utils/cn';
import { ToolIcon } from './ToolIcon';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  sub: string;
  icon: string;
  dot?: string;
  badge?: string;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose }) => {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const matchedTools = TOOLS.filter((t) => {
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.shortDescription.toLowerCase().includes(q) ||
        t.categoryLabel.toLowerCase().includes(q) ||
        t.acceptedExtensions.some((ext) => ext.includes(q))
      );
    }).slice(0, q ? 12 : 8);

    const actions = [
      {
        id: 'act-batch',
        label: 'Open Batch Studio',
        sub: 'Process up to 20 files into one ZIP',
        icon: 'Layers',
        run: () => navigate('/batch'),
      },
      {
        id: 'act-dash',
        label: 'Open Workspace Dashboard',
        sub: 'Live history & real usage stats',
        icon: 'LayoutDashboard',
        run: () => navigate('/dashboard'),
      },
      {
        id: 'act-theme',
        label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`,
        sub: 'Toggle workspace appearance',
        icon: 'Theme',
        run: () => toggleTheme(),
      },
    ].filter((a) => !q || a.label.toLowerCase().includes(q));

    return [
      ...matchedTools.map((t) => ({
        id: t.slug,
        label: t.name,
        sub: `${t.categoryLabel} — ${t.shortDescription}`,
        icon: t.icon,
        dot: CATEGORY_META[t.category].accentDot,
        badge: t.badge,
        run: () => navigate(`/tools/${t.slug}`),
      })),
      ...actions,
    ];
  }, [query, navigate, theme, toggleTheme]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const select = (idx: number) => {
    const item = items[idx];
    if (!item) return;
    item.run();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-elevated animate-slide-up dark:border-white/[0.12] dark:bg-carbon-900"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIdx((i) => Math.min(i + 1, Math.max(0, items.length - 1)));
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIdx((i) => Math.max(i - 1, 0));
          }
          if (e.key === 'Enter') {
            e.preventDefault();
            select(activeIdx);
          }
        }}
      >
        <div className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3.5 dark:border-white/[0.08]">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools, formats (.pdf, .svg, .zip), or actions..."
            className="w-full bg-transparent text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/[0.06] dark:hover:text-zinc-200"
            aria-label="Close command palette"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500">No matching tools or actions.</p>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => select(idx)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                  idx === activeIdx
                    ? 'bg-zinc-100 text-zinc-950 dark:bg-white/[0.08] dark:text-white'
                    : 'text-zinc-700 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-white/[0.04]',
                )}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200/80 bg-white text-zinc-700 dark:border-white/[0.08] dark:bg-carbon-800 dark:text-zinc-200">
                  {item.icon === 'Layers' ? (
                    <Layers className="h-4 w-4" />
                  ) : item.icon === 'LayoutDashboard' ? (
                    <LayoutDashboard className="h-4 w-4" />
                  ) : item.icon === 'Theme' ? (
                    theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />
                  ) : (
                    <ToolIcon name={item.icon} className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold">{item.label}</span>
                    {item.dot && (
                      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', item.dot)} />
                    )}
                    {item.badge && (
                      <span className="rounded-md bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-600 dark:bg-white/[0.08] dark:text-zinc-300">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-zinc-500">{item.sub}</p>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-zinc-100 px-4 py-2 text-[11px] text-zinc-500 dark:border-white/[0.06]">
          <span className="font-mono">↑↓ navigate • ↵ open • esc close</span>
          <span className="font-mono">{TOOLS.length} tools</span>
        </div>
      </div>
    </div>
  );
};
