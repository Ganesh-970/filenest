import React from 'react';
import { Cpu, Server, ShieldCheck, Sparkles } from 'lucide-react';
import type { ProcessingMode } from '../types';
import { cn } from '../utils/cn';

export const PrivacyBadge: React.FC<{ mode: ProcessingMode; className?: string }> = ({
  mode,
  className,
}) => {
  if (mode === 'browser' || mode === 'hybrid') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300',
          className,
        )}
      >
        <ShieldCheck className="h-3.5 w-3.5" />
        {mode === 'hybrid' ? 'local-first / privacy' : 'runs in browser'}
      </span>
    );
  }
  if (mode === 'ai') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-accent-500/25 bg-accent-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-accent-700 dark:text-accent-300',
          className,
        )}
      >
        <Sparkles className="h-3.5 w-3.5" />
        llm api required
      </span>
    );
  }
  if (mode === 'planned') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-amber-700 dark:text-amber-300',
          className,
        )}
      >
        <Cpu className="h-3.5 w-3.5" />
        engine required
      </span>
    );
  }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-zinc-400',
        className,
      )}
    >
      <Server className="h-3.5 w-3.5" />
      local backend • auto-deleted
    </span>
  );
};
