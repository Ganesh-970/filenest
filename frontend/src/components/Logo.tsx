import React from 'react';
import { cn } from '../utils/cn';

interface LogoProps {
  className?: string;
  showWordmark?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ className, showWordmark = true }) => (
  <span className={cn('inline-flex items-center gap-2.5 select-none group', className)}>
    <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-950 text-white shadow-sm transition-transform duration-300 ease-bounce group-hover:scale-110 group-hover:-rotate-3 dark:bg-zinc-50 dark:text-zinc-950">
      <svg viewBox="0 0 24 24" fill="none" className="h-4.5 w-4.5" aria-hidden="true">
        <path
          d="M7 3.75h6.25L18.25 8.75v11.5a1 1 0 01-1 1H7a1 1 0 01-1-1V4.75a1 1 0 011-1z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M13 4v5h5" stroke="#6366f1" strokeWidth="2" strokeLinejoin="round" />
        <path d="M9.5 13.5h5M9.5 17h3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </span>
    {showWordmark && (
      <span className="font-display text-[17px] font-bold tracking-tight text-zinc-950 dark:text-white">
        FileNest
      </span>
    )}
  </span>
);
