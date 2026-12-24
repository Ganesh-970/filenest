import React, { useEffect, useState } from 'react';
import { FileText, Loader2, Send, Trash2 } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { apiRequest, ApiError, uploadWithProgress } from '../../services/api';
import type { CapabilitiesResponse } from '../../types';
import { cn } from '../../utils/cn';
import { AiSetupBanner } from './AiSetupBanner';

interface IndexedDoc {
  doc_id: string;
  filename: string;
  page_count: number;
  char_count: number;
  estimated_tokens: number;
  expires_in_minutes: number;
}

interface Turn {
  role: 'user' | 'assistant';
  content: string;
  source_pages?: number[];
}

export const DocumentChatTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [caps, setCaps] = useState<CapabilitiesResponse | null>(null);
  const [doc, setDoc] = useState<IndexedDoc | null>(null);
  const [indexing, setIndexing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Turn[]>([]);
  const [error, setError] = useState<string | null>(null);

  const indexFile = async (f: File) => {
    setIndexing(true);
    setError(null);
    setMessages([]);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const indexed = await uploadWithProgress<IndexedDoc>('/api/ai/chat/index', fd);
      setDoc(indexed);
      toast.success('Document indexed', `${indexed.page_count} page(s) ready for Q&A.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not index document.');
    } finally {
      setIndexing(false);
    }
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => /\.(pdf|docx|txt|md)$/i.test(f.name));
    if (incoming) indexFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doc || !question.trim() || asking) return;
    const q = question.trim();
    setQuestion('');
    setError(null);
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setAsking(true);
    try {
      const resp = await apiRequest<{ answer: string; source_pages: number[] }>('/api/ai/chat/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doc_id: doc.doc_id,
          question: q,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: resp.answer, source_pages: resp.source_pages },
      ]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not answer question.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      <AiSetupBanner onStatus={setCaps} />
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {!doc ? (
        <div className="surface-card p-6">
          {indexing ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14 text-sm text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
              Extracting text and building page-citation index...
            </div>
          ) : (
            <Dropzone
              accept=".pdf,.docx,.txt,.md"
              acceptedExtensions={['.pdf', '.docx', '.txt', '.md']}
              onFiles={(fs) => indexFile(fs[0])}
              title="Upload a document to start grounded Q&A"
              subtitle="Answers cite source page numbers and avoid unsupported claims. Sessions expire automatically."
              buttonLabel="Select Document"
            />
          )}
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-navy-950">
            <div className="flex items-center gap-2.5">
              <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{doc.filename}</p>
                <p className="font-mono text-[11px] text-slate-500">
                  {doc.page_count} pages • ~{doc.estimated_tokens.toLocaleString()} est. tokens • auto-expires in {doc.expires_in_minutes}m
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                setDoc(null);
                setMessages([]);
              }}
              className="btn-secondary !py-1.5 !px-3 text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" /> Close Session
            </button>
          </div>

          <div className="h-[380px] space-y-4 overflow-y-auto p-5">
            {messages.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  Ask anything about {doc.filename}
                </p>
                <p className="mt-1 max-w-sm text-xs">
                  FileNest retrieves the most relevant pages before querying your configured LLM and cites page numbers for verification.
                </p>
              </div>
            )}
            {messages.map((m, idx) => (
              <div key={idx} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed',
                    m.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200',
                  )}
                >
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.source_pages && m.source_pages.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2 dark:border-slate-700/70">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Sources:
                      </span>
                      {m.source_pages.map((p) => (
                        <span
                          key={p}
                          className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
                        >
                          Page {p}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {asking && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                Searching relevant pages & generating grounded answer...
              </div>
            )}
          </div>

          <form onSubmit={ask} className="flex gap-2 border-t border-slate-200 p-4 dark:border-slate-800">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                caps && !caps.ai_configured
                  ? 'Configure an LLM API key in backend/.env to ask questions'
                  : 'Ask a question grounded in this document...'
              }
              disabled={asking || (caps !== null && !caps.ai_configured)}
              className="input-field"
            />
            <button
              type="submit"
              disabled={asking || !question.trim() || (caps !== null && !caps.ai_configured)}
              className="btn-primary shrink-0"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
