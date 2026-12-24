import React, { useEffect, useState } from 'react';
import { Copy, Download, Info, RotateCcw, Zap } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { ApiError, uploadWithProgress } from '../../services/api';
import type { CapabilitiesResponse } from '../../types';
import { cn } from '../../utils/cn';
import { formatBytes, stripExtension } from '../../utils/format';
import { AiSetupBanner } from './AiSetupBanner';

interface InspectResult {
  filename: string;
  page_count: number;
  char_count: number;
  word_count: number;
  estimated_tokens: number;
  preview_text: string;
}

interface OptimizeResult {
  filename: string;
  page_count: number;
  chunks_processed: number;
  target_mode: string;
  original_tokens_est: number;
  optimized_tokens_est: number;
  token_reduction_percent: number;
  token_method: string;
  original_preview: string;
  optimized_text: string;
  retention_note: string;
  provider: string;
  model: string;
}

export const ContextOptimizerTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [caps, setCaps] = useState<CapabilitiesResponse | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [inspect, setInspect] = useState<InspectResult | null>(null);
  const [mode, setMode] = useState<'conservative' | 'balanced' | 'aggressive'>('balanced');
  const [viewTab, setViewTab] = useState<'compare' | 'optimized' | 'original'>('compare');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OptimizeResult | null>(null);

  const selectFile = async (f: File) => {
    setFile(f);
    setResult(null);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const info = await uploadWithProgress<InspectResult>('/api/ai/inspect', fd);
      setInspect(info);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to extract document text.');
      setInspect(null);
    }
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => /\.(pdf|docx|txt|md)$/i.test(f.name));
    if (incoming) selectFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOptimize = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(15);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('target_mode', mode);
      const res = await uploadWithProgress<OptimizeResult>('/api/ai/optimize-context', fd, setProgress);
      setResult(res);
      toast.success(
        'Context optimized',
        `Reduced estimated tokens by ${res.token_reduction_percent.toFixed(1)}%.`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Context optimization failed.');
    } finally {
      setProcessing(false);
    }
  };

  const copyOptimized = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.optimized_text);
    toast.success('Optimized context copied');
  };

  const downloadOptimized = () => {
    if (!result) return;
    const blob = new Blob([result.optimized_text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${stripExtension(result.filename)}_optimized_context.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <AiSetupBanner onStatus={setCaps} />
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      <div className="surface-card p-6 space-y-6">
        {!file ? (
          <Dropzone
            accept=".pdf,.docx,.txt,.md"
            acceptedExtensions={['.pdf', '.docx', '.txt', '.md']}
            onFiles={(fs) => selectFile(fs[0])}
            title="Upload a document to optimize for AI context windows"
            subtitle="Inspects real extracted token counts immediately, then compacts content into structured Markdown via your configured LLM."
            buttonLabel="Select Document"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">
                  {formatBytes(file.size)}
                  {inspect
                    ? ` • ${inspect.page_count} page(s) • ${inspect.word_count.toLocaleString()} words • ~${inspect.estimated_tokens.toLocaleString()} est. tokens`
                    : ''}
                </p>
              </div>
              <button
                onClick={() => {
                  setFile(null);
                  setInspect(null);
                  setResult(null);
                }}
                className="btn-secondary !py-1.5 !px-3 text-xs"
              >
                Change File
              </button>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Compression Target
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { id: 'conservative', title: 'Conservative', desc: 'Deduplicates lightly (~60–75%). Retains nuanced detail.' },
                  { id: 'balanced', title: 'Balanced', desc: 'Structured dense bullets (~35–55%). Best default.' },
                  { id: 'aggressive', title: 'Aggressive', desc: 'Maximum density (~20–30%). Essential facts & rules only.' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id as 'conservative' | 'balanced' | 'aggressive')}
                    className={cn(
                      'rounded-xl border p-3.5 text-left transition-all',
                      mode === opt.id
                        ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20 dark:bg-indigo-500/10'
                        : 'border-slate-200 dark:border-slate-700',
                    )}
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{opt.title}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {inspect && !result && (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Extracted Source Preview (works locally without an LLM key)
                </p>
                <textarea
                  readOnly
                  value={inspect.preview_text}
                  className="input-field h-40 resize-y font-mono text-xs leading-relaxed"
                />
              </div>
            )}

            {processing && <ProgressBar value={progress} label="Optimizing document context chunks..." />}

            <div className="flex justify-end gap-3">
              <button onClick={() => { setFile(null); setInspect(null); setResult(null); }} className="btn-secondary">
                <RotateCcw className="h-4 w-4" /> Reset
              </button>
              <button
                onClick={handleOptimize}
                disabled={processing || (caps !== null && !caps.ai_configured)}
                className="btn-primary"
              >
                <Zap className="h-4 w-4" />
                {processing ? 'Optimizing...' : 'Optimize Context'}
              </button>
            </div>
          </>
        )}
      </div>

      {result && (
        <div className="surface-card p-6 space-y-5 animate-slide-up">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4 dark:bg-navy-950">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Original (Est. Tokens)</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                {result.original_tokens_est.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 dark:bg-navy-950">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Optimized (Est. Tokens)</p>
              <p className="mt-1 font-mono text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                {result.optimized_tokens_est.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-4 dark:bg-emerald-500/10">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Token Reduction</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                {result.token_reduction_percent > 0 ? `−${result.token_reduction_percent.toFixed(1)}%` : `${result.token_reduction_percent.toFixed(1)}%`}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5 text-xs text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p>{result.retention_note}</p>
              <p className="mt-1 opacity-80">Token counts are {result.token_method}.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-navy-950">
              {(['compare', 'optimized', 'original'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setViewTab(tab)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors',
                    viewTab === tab
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-navy-800 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200',
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={copyOptimized} className="btn-secondary !py-1.5 !px-3 text-xs">
                <Copy className="h-3.5 w-3.5" /> Copy Optimized
              </button>
              <button onClick={downloadOptimized} className="btn-primary !py-1.5 !px-3 text-xs">
                <Download className="h-3.5 w-3.5" /> Download .MD
              </button>
            </div>
          </div>

          {viewTab === 'compare' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-500">Original Content</p>
                <textarea readOnly value={result.original_preview} className="input-field h-80 resize-y font-mono text-xs leading-relaxed" />
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">Optimized AI Context</p>
                <textarea readOnly value={result.optimized_text} className="input-field h-80 resize-y font-mono text-xs leading-relaxed border-indigo-200 dark:border-indigo-500/40" />
              </div>
            </div>
          )}
          {viewTab === 'optimized' && (
            <textarea readOnly value={result.optimized_text} className="input-field h-96 resize-y font-mono text-xs leading-relaxed" />
          )}
          {viewTab === 'original' && (
            <textarea readOnly value={result.original_preview} className="input-field h-96 resize-y font-mono text-xs leading-relaxed" />
          )}
        </div>
      )}
    </div>
  );
};
