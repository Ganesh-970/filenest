import React, { useRef, useState } from 'react';
import { FolderOpen, UploadCloud } from 'lucide-react';
import { cn } from '../utils/cn';
import { getFileExtension } from '../utils/format';

interface DropzoneProps {
  accept?: string;
  acceptedExtensions?: string[];
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  title?: string;
  subtitle?: string;
  buttonLabel?: string;
  size?: 'default' | 'large' | 'compact';
  className?: string;
  onRejected?: (message: string) => void;
}

export const Dropzone: React.FC<DropzoneProps> = ({
  accept,
  acceptedExtensions,
  multiple = false,
  onFiles,
  title = 'Drag & drop your file here',
  subtitle,
  buttonLabel = 'Select Files',
  size = 'default',
  className,
  onRejected,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const filterFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const raw = Array.from(list);
    if (!acceptedExtensions || acceptedExtensions.length === 0) {
      onFiles(multiple ? raw : raw.slice(0, 1));
      return;
    }
    const allowed = new Set(acceptedExtensions.map((e) => e.toLowerCase()));
    const valid = raw.filter((f) => allowed.has(getFileExtension(f.name)));
    const rejected = raw.filter((f) => !allowed.has(getFileExtension(f.name)));
    if (rejected.length > 0 && onRejected) {
      const extList = acceptedExtensions.map((e) => e.replace('.', '').toUpperCase()).join(', ');
      onRejected(
        `Skipped ${rejected.map((f) => f.name).join(', ')}. Supported formats: ${extList}.`,
      );
    }
    if (valid.length > 0) {
      onFiles(multiple ? valid : valid.slice(0, 1));
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        filterFiles(e.dataTransfer.files);
      }}
      onClick={() => inputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      className={cn(
        'group relative cursor-pointer overflow-hidden rounded-2xl border border-dashed transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-accent-500/40',
        dragging
          ? 'border-accent-500 bg-accent-50/70 dark:border-accent-400 dark:bg-accent-500/10'
          : 'border-zinc-300 bg-zinc-50/70 hover:border-zinc-400 hover:bg-zinc-100/80 dark:border-white/[0.14] dark:bg-carbon-950/70 dark:hover:border-white/[0.28] dark:hover:bg-white/[0.02]',
        size === 'large' && 'px-6 py-11 sm:px-10 sm:py-12',
        size === 'default' && 'px-6 py-10',
        size === 'compact' && 'px-5 py-6',
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          filterFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <div className="flex flex-col items-center text-center">
        <div
          className={cn(
            'mb-4 flex items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-800 shadow-sm transition-transform duration-300 ease-bounce group-hover:-translate-y-1 group-hover:scale-110 dark:border-white/[0.1] dark:bg-carbon-850 dark:text-zinc-100',
            size === 'large' ? 'h-14 w-14' : 'h-12 w-12',
          )}
        >
          <UploadCloud className={size === 'large' ? 'h-6 w-6' : 'h-5 w-5'} />
        </div>
        <p
          className={cn(
            'font-display font-semibold tracking-tight text-zinc-950 dark:text-white',
            size === 'large' ? 'text-lg' : 'text-[15px]',
          )}
        >
          {dragging ? 'Release to load files' : title}
        </p>
        {subtitle && (
          <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            {subtitle}
          </p>
        )}
        <div className="mt-5 inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-200 ease-bounce group-hover:scale-105 group-hover:bg-accent-600 dark:bg-zinc-100 dark:text-zinc-950 dark:group-hover:bg-white">
          <FolderOpen className="h-3.5 w-3.5" />
          {buttonLabel}
        </div>
      </div>
    </div>
  );
};
