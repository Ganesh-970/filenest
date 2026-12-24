import React from 'react';
import { cn } from '../utils/cn';

interface LogoProps {
  className?: string;
  showWordmark?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ className, showWordmark = true }) => (
  <span className={cn('inline-flex items-center gap-2.5 select-none group', className)}>
    <img
      src="/icons/logo-128.png"
      alt="FileNest"
      width={32}
      height={32}
      className="h-8 w-8 rounded-lg object-cover shadow-sm ring-1 ring-black/10 transition-transform duration-300 ease-bounce group-hover:scale-110 group-hover:-rotate-3 dark:ring-white/15"
    />
    {showWordmark && (
      <span className="font-display text-[17px] font-bold tracking-tight text-zinc-950 dark:text-white">
        FileNest
      </span>
    )}
  </span>
);
