import React, { useEffect, useState } from 'react';
import { Copy, RotateCcw, Sparkles } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { ApiError, uploadWithProgress } from '../../services/api';
import type { CapabilitiesResponse } from '../../types';
import { formatBytes } from '../../utils/format';
import { AiSetupBanner } from './AiSetupBanner';

interface TopicResponse {
  filename: string;
  page_count: number;
  provider: string;
  model: string;
  result: {
    headings?: Array<{ level: number; text: string; page?: string }>;
    definitions?: Array<{ term: string; definition: string; page?: string }>;
    topics?: Array<{ name: string; subtopics?: string[]; key_points?: string[]; pages?: string }>;
    study_notes?: string[];
  };
}

export const TopicExtractorTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [caps, setCaps] = useState<CapabilitiesResponse | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<TopicResponse | null>(null);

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
      const res = await uploadWithProgress<TopicResponse>('/api/ai/topics', fd, setProgress);
      setData(res);
      toast.success('Topics extracted', `Organized ${res.result.topics?.length || 0} topic(s).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Topic extraction failed.');
    } finally {
      setProcessing(false);
    }
  };

  const copyNotes = async () => {
    if (!data) return;
    const notes = [
      `# Study Notes: ${data.filename}`,
      ...(data.result.definitions || []).map((d) => `- **${d.term}**: ${d.definition}`),
      '',
      ...(data.result.study_notes || []).map((n) => `- ${n}`),
    ];
    await navigator.clipboard.writeText(notes.join('\n'));
    toast.success('Study notes copied');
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
              setData(null);
            }}
            title="Upload a document to extract topics & study notes"
            subtitle="Identifies headings, definitions, topic hierarchies, and concise bulleted study notes."
            buttonLabel="Select Document"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">{formatBytes(file.size)}</p>
              </div>
              <button onClick={() => { setFile(null); setData(null); }} className="btn-secondary !py-1.5 !px-3 text-xs">
                Change File
              </button>
            </div>
            {processing && <ProgressBar value={progress} label="Extracting headings, definitions, and concepts..." />}
            <div className="flex justify-end gap-3">
              <button onClick={() => { setFile(null); setData(null); }} className="btn-secondary">
                <RotateCcw className="h-4 w-4" /> Reset
              </button>
              <button onClick={handleRun} disabled={processing || (caps !== null && !caps.ai_configured)} className="btn-primary">
                <Sparkles className="h-4 w-4" /> Extract Topics
              </button>
            </div>
          </>
        )}
      </div>

      {data && (
        <div className="space-y-6 animate-slide-up">
          {data.result.topics && data.result.topics.length > 0 && (
            <div className="surface-card p-6">
              <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Organized Topics
              </h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {data.result.topics.map((t, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-navy-950">
                    <div className="flex items-center justify-between">
                      <h4 className="font-semibold text-slate-900 dark:text-white">{t.name}</h4>
                      {t.pages && <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400">p.{t.pages}</span>}
                    </div>
                    {t.key_points && (
                      <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                        {t.key_points.map((kp, k) => <li key={k}>• {kp}</li>)}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.result.definitions && data.result.definitions.length > 0 && (
            <div className="surface-card p-6">
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Key Definitions
              </h3>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.result.definitions.map((d, i) => (
                  <div key={i} className="py-3">
                    <dt className="text-sm font-semibold text-slate-900 dark:text-white">{d.term}</dt>
                    <dd className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{d.definition}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {data.result.study_notes && data.result.study_notes.length > 0 && (
            <div className="surface-card p-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Study Notes
                </h3>
                <button onClick={copyNotes} className="btn-secondary !py-1.5 !px-3 text-xs">
                  <Copy className="h-3.5 w-3.5" /> Copy Notes
                </button>
              </div>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                {data.result.study_notes.map((n, i) => (
                  <li key={i} className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />{n}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
