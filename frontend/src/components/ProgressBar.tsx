import React from 'react';
import { cn } from '../utils/cn';

interface ProgressBarProps {
  value: number;
  label?: string;
  indeterminate?: boolean;
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  label,
  indeterminate,
  className,
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={cn('w-full', className)}>
      {(label || !indeterminate) && (
        <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
          <span>{label || 'Processing...'}</span>
          {!indeterminate && <span className="font-mono tabular-nums">{clamped}%</span>}
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
        <div
          className={cn(
            'h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 transition-all duration-300',
            indeterminate && 'w-1/2 animate-pulse',
          )}
          style={indeterminate ? undefined : { width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};
