import React, { useEffect, useState } from 'react';
import { Copy, RotateCcw, Sparkles } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { ApiError, uploadWithProgress } from '../../services/api';
import type { CapabilitiesResponse } from '../../types';
import { cn } from '../../utils/cn';
import { formatBytes } from '../../utils/format';
import { AiSetupBanner } from './AiSetupBanner';

interface SummaryPayload {
  filename: string;
  page_count: number;
  chunks_processed: number;
  original_tokens_est: number;
  provider: string;
  model: string;
  summary: {
    title?: string;
    overview?: string;
    key_takeaways?: string[];
    important_topics?: Array<{ topic: string; description: string; pages?: string }>;
    notable_entities_or_metrics?: string[];
  };
}

export const AiSummarizerTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [caps, setCaps] = useState<CapabilitiesResponse | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [detail, setDetail] = useState<'concise' | 'balanced' | 'detailed'>('balanced');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SummaryPayload | null>(null);

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => /\.(pdf|docx|txt|md)$/i.test(f.name));
    if (incoming) setFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRun = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(15);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('detail_level', detail);
      const res = await uploadWithProgress<SummaryPayload>('/api/ai/summarize', fd, setProgress);
      setResult(res);
      toast.success('Summary generated', `Analyzed ${res.page_count} page(s).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to summarize document.');
    } finally {
      setProcessing(false);
    }
  };

  const copyMarkdown = async () => {
    if (!result) return;
    const s = result.summary;
    const lines = [
      `# ${s.title || result.filename}`,
      '',
      s.overview || '',
      '',
      '## Key Takeaways',
      ...(s.key_takeaways || []).map((t) => `- ${t}`),
      '',
      '## Important Topics',
      ...(s.important_topics || []).map((t) => `- **${t.topic}**${t.pages ? ` (p. ${t.pages})` : ''}: ${t.description}`),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    toast.success('Summary copied as Markdown');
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
            onFiles={(fs) => {
              setFile(fs[0]);
              setResult(null);
              setError(null);
            }}
            title="Upload a PDF, DOCX, TXT, or Markdown file"
            subtitle="Long documents are automatically split into page-tagged chunks before generating a structured summary."
            buttonLabel="Select Document"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">{formatBytes(file.size)}</p>
              </div>
              <button
                onClick={() => {
                  setFile(null);
                  setResult(null);
                  setError(null);
                }}
                className="btn-secondary !py-1.5 !px-3 text-xs"
              >
                Change File
              </button>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Summary Depth</p>
              <div className="grid grid-cols-3 gap-2">
                {(['concise', 'balanced', 'detailed'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDetail(lvl)}
                    className={cn(
                      'rounded-xl border px-3 py-2 text-sm font-semibold capitalize transition-colors',
                      detail === lvl
                        ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300',
                    )}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            {processing && <ProgressBar value={progress} label="Extracting pages and synthesizing summary..." />}

            <div className="flex justify-end gap-3">
              <button onClick={() => { setFile(null); setResult(null); }} className="btn-secondary">
                <RotateCcw className="h-4 w-4" /> Reset
              </button>
              <button
                onClick={handleRun}
                disabled={processing || (caps !== null && !caps.ai_configured)}
                className="btn-primary"
              >
                <Sparkles className="h-4 w-4" />
                {processing ? 'Summarizing...' : 'Generate Summary'}
              </button>
            </div>
          </>
        )}
      </div>

      {result && (
        <div className="surface-card p-6 space-y-6 animate-slide-up">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {result.summary.title || result.filename}
              </h2>
              <p className="mt-1 font-mono text-xs text-slate-500">
                {result.page_count} page(s) • {result.chunks_processed} chunk(s) • ~{result.original_tokens_est.toLocaleString()} est. tokens • {result.provider}/{result.model}
              </p>
            </div>
            <button onClick={copyMarkdown} className="btn-secondary !py-1.5 !px-3 text-xs">
              <Copy className="h-3.5 w-3.5" /> Copy Markdown
            </button>
          </div>

          {result.summary.overview && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Overview</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{result.summary.overview}</p>
            </div>
          )}

          {result.summary.key_takeaways && result.summary.key_takeaways.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Key Takeaways</h3>
              <ul className="mt-2 space-y-2">
                {result.summary.key_takeaways.map((t, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.summary.important_topics && result.summary.important_topics.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Important Topics</h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {result.summary.important_topics.map((topic, i) => (
                  <div key={i} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-navy-950">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{topic.topic}</p>
                      {topic.pages && (
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                          p. {topic.pages}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{topic.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
