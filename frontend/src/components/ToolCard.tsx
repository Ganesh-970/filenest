import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { CATEGORY_META } from '../data/tools';
import type { ToolDefinition } from '../types';
import { cn } from '../utils/cn';
import { ToolIcon } from './ToolIcon';

export const ToolCard: React.FC<{ tool: ToolDefinition; compact?: boolean }> = ({ tool, compact }) => {
  const cat = CATEGORY_META[tool.category];
  return (
    <Link
      to={`/tools/${tool.slug}`}
      className={cn(
        'group surface-card-hover flex h-full flex-col justify-between p-5',
        compact && 'p-4',
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200/80 bg-zinc-50 text-zinc-800 transition-transform duration-300 ease-bounce group-hover:scale-110 group-hover:border-zinc-300 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-100 dark:group-hover:border-white/[0.18]">
            <ToolIcon name={tool.icon} className="h-[18px] w-[18px]" />
          </div>
          {tool.badge ? (
            <span
              className={cn(
                'rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium',
                tool.badge === 'New'
                  ? 'border-accent-500/30 bg-accent-50 text-accent-700 dark:border-accent-400/30 dark:bg-accent-500/15 dark:text-accent-300'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-400',
              )}
            >
              {tool.badge}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
              <span className={cn('h-1.5 w-1.5 rounded-full', cat.accentDot)} />
              {cat.shortLabel}
            </span>
          )}
        </div>
        <h3 className="mt-4 font-display text-[15px] font-semibold tracking-tight text-zinc-950 transition-colors group-hover:text-accent-600 dark:text-zinc-100 dark:group-hover:text-accent-400">
          {tool.name}
        </h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
          {tool.shortDescription}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs font-medium text-zinc-500 group-hover:text-zinc-950 dark:border-white/[0.05] dark:text-zinc-500 dark:group-hover:text-zinc-200">
        <span>Open</span>
        <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 ease-bounce group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
};
