import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { suggestToolsForExtension } from '../data/tools';
import { usePendingFiles } from '../hooks/usePendingFiles';
import { formatBytes, getFileExtension } from '../utils/format';
import { Dropzone } from './Dropzone';
import { ToolIcon } from './ToolIcon';

export const SmartUploadCard: React.FC<{ size?: 'large' | 'default' | 'compact' }> = ({
  size = 'large',
}) => {
  const navigate = useNavigate();
  const { setPendingFiles } = usePendingFiles();
  const [files, setFiles] = useState<File[]>([]);

  const firstExt = files.length > 0 ? getFileExtension(files[0].name) : '';
  const suggestions = firstExt ? suggestToolsForExtension(firstExt) : [];

  const launchTool = (slug: string) => {
    setPendingFiles(files);
    navigate(`/tools/${slug}`);
  };

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-card dark:border-white/[0.1] dark:bg-carbon-900 dark:shadow-elevated">
      {/* Subtle studio window chrome */}
      <div className="flex items-center justify-between border-b border-zinc-200/80 bg-zinc-50/80 px-4 py-2.5 dark:border-white/[0.06] dark:bg-white/[0.02]">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
          <span className="ml-2 font-mono text-[11px] text-zinc-500">workspace / smart-drop</span>
        </div>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          ready
        </span>
      </div>

      <div className="p-4 sm:p-5">
        <Dropzone
          multiple
          onFiles={setFiles}
          size={size}
          title="Drop any file to route it automatically"
          subtitle="PDF, JPG, PNG, WEBP, SVG, DOCX, PPTX, XLSX, ZIP, JSON, CSV, TXT or Markdown."
          buttonLabel="Browse Files"
        />

        {files.length > 0 && (
          <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 text-left animate-slide-up dark:border-white/[0.08] dark:bg-carbon-950/80">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-600/10 text-accent-600 dark:bg-accent-500/20 dark:text-accent-400">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                    {files.length === 1 ? files[0].name : `${files.length} files queued`}
                  </p>
                  <p className="font-mono text-[11px] text-zinc-500">
                    {firstExt ? `${firstExt.replace('.', '').toUpperCase()} detected` : 'Ready'} •{' '}
                    {formatBytes(files.reduce((sum, f) => sum + f.size, 0))}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFiles([])}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700 dark:hover:bg-white/[0.08] dark:hover:text-zinc-200"
                aria-label="Clear files"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {suggestions.length > 0 && (
              <div className="mt-3.5 flex flex-wrap gap-2">
                {suggestions.slice(0, 8).map((tool) => (
                  <button
                    key={tool.slug}
                    type="button"
                    onClick={() => launchTool(tool.slug)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-sm hover:border-accent-500/50 hover:text-accent-700 dark:border-white/[0.1] dark:bg-carbon-850 dark:text-zinc-200 dark:hover:border-accent-400/50 dark:hover:text-white"
                  >
                    <ToolIcon name={tool.icon} className="h-3.5 w-3.5 text-accent-600 dark:text-accent-400" />
                    {tool.name}
                    <ArrowRight className="h-3 w-3 opacity-50" />
                  </button>
                ))}
                {files.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPendingFiles(files);
                      navigate('/batch');
                    }}
                    className="btn-accent !px-3.5 !py-1.5 text-xs"
                  >
                    Batch Process ({files.length})
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
