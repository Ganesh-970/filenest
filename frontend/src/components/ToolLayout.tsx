import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Download, RotateCcw } from 'lucide-react';
import type { ProcessResult, ToolDefinition } from '../types';
import { formatBytes, formatReduction } from '../utils/format';
import { resolveApiUrl, triggerDownload } from '../services/api';
import { PrivacyBadge } from './PrivacyBadge';
import { ToolIcon } from './ToolIcon';

interface ToolLayoutProps {
  tool: ToolDefinition;
  children: React.ReactNode;
}

export const ToolLayout: React.FC<ToolLayoutProps> = ({ tool, children }) => (
  <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 animate-fade-in">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <Link
        to="/tools"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-zinc-500 transition-all hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All Tools
      </Link>
      <PrivacyBadge mode={tool.mode} />
    </div>

    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-950 p-3 text-white shadow-sm dark:border-white/[0.12] dark:bg-zinc-100 dark:text-zinc-950">
        <ToolIcon name={tool.icon} className="h-6 w-6" />
      </div>
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
            {tool.name}
          </h1>
          <span className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-zinc-600 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-zinc-400">
            {tool.categoryLabel}
          </span>
        </div>
        <p className="mt-1.5 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
          {tool.shortDescription}
        </p>
      </div>
    </div>

    {children}
  </div>
);

export const ErrorAlert: React.FC<{ message: string; onDismiss?: () => void }> = ({
  message,
  onDismiss,
}) => (
  <div className="flex items-start gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
    <div className="flex-1 leading-relaxed">{message}</div>
    {onDismiss && (
      <button onClick={onDismiss} className="text-xs font-semibold underline hover:opacity-80">
        Dismiss
      </button>
    )}
  </div>
);

export const ResultPanel: React.FC<{
  result: ProcessResult;
  onReset: () => void;
  showPdfPreview?: boolean;
  extraPreview?: React.ReactNode;
}> = ({ result, onReset, showPdfPreview, extraPreview }) => {
  const isPdf = result.mime_type === 'application/pdf';
  const isImage = result.mime_type.startsWith('image/');
  const previewUrl = resolveApiUrl(`/api/files/${result.artifact_id}/preview`);

  return (
    <div className="surface-card overflow-hidden border-emerald-500/30 animate-slide-up">
      <div className="flex flex-col gap-4 border-b border-zinc-200/80 bg-emerald-500/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08]">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-zinc-950 dark:text-white">Ready to download</p>
            <p className="mt-0.5 font-mono text-xs text-zinc-600 dark:text-zinc-300">
              {result.filename}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => triggerDownload(result.download_url, result.filename)}
            className="btn-primary"
          >
            <Download className="h-4 w-4" />
            Download File
          </button>
          <button onClick={onReset} className="btn-secondary">
            <RotateCcw className="h-4 w-4" />
            Process Another
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
        <Stat label="Original Size" value={formatBytes(result.original_size_bytes)} mono />
        <Stat label="Output Size" value={formatBytes(result.output_size_bytes)} mono />
        <Stat
          label="Size Change"
          value={formatReduction(result.reduction_percent)}
          mono
          accent={result.reduction_percent > 0 ? 'emerald' : 'slate'}
        />
        <Stat label="Engine" value={result.engine || 'FileNest'} />
      </div>

      {result.notes && result.notes.length > 0 && (
        <div className="mx-5 mb-5 space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-700 dark:border-white/[0.08] dark:bg-carbon-950 dark:text-zinc-300">
          {result.notes.map((n, i) => (
            <p key={i}>• {n}</p>
          ))}
        </div>
      )}

      {extraPreview && <div className="px-5 pb-5">{extraPreview}</div>}

      {isImage && !extraPreview && (
        <div className="px-5 pb-5">
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 p-3 dark:border-white/[0.08] dark:bg-carbon-950">
            <img
              src={previewUrl}
              alt={result.filename}
              className="mx-auto max-h-96 rounded-lg object-contain"
            />
          </div>
        </div>
      )}

      {isPdf && showPdfPreview !== false && (
        <div className="px-5 pb-5">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-500">PDF Preview</p>
            <a
              href={previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-accent-600 hover:underline dark:text-accent-400"
            >
              Open in new tab
            </a>
          </div>
          <iframe
            title={`Preview ${result.filename}`}
            src={previewUrl}
            className="h-[460px] w-full rounded-xl border border-zinc-200 bg-zinc-100 dark:border-white/[0.08] dark:bg-carbon-950"
          />
        </div>
      )}
    </div>
  );
};

const Stat: React.FC<{
  label: string;
  value: string;
  mono?: boolean;
  accent?: 'emerald' | 'slate';
}> = ({ label, value, mono, accent }) => (
  <div className="rounded-xl border border-zinc-200/70 bg-zinc-50 px-3.5 py-3 dark:border-white/[0.06] dark:bg-carbon-950/80">
    <p className="font-mono text-[10px] font-medium uppercase tracking-wider text-zinc-500">
      {label}
    </p>
    <p
      className={`mt-1 text-sm font-semibold ${mono ? 'font-mono' : ''} ${
        accent === 'emerald'
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-zinc-950 dark:text-zinc-100'
      }`}
    >
      {value}
    </p>
  </div>
);
