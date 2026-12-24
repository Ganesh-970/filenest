import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Terminal } from 'lucide-react';
import { api } from '../../services/api';
import type { CapabilitiesResponse } from '../../types';

interface AiSetupBannerProps {
  onStatus?: (caps: CapabilitiesResponse | null) => void;
}

export const AiSetupBanner: React.FC<AiSetupBannerProps> = ({ onStatus }) => {
  const [caps, setCaps] = useState<CapabilitiesResponse | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    api
      .capabilities()
      .then((c) => {
        setCaps(c);
        onStatus?.(c);
      })
      .catch(() => {
        setOffline(true);
        onStatus?.(null);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (offline) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        Unable to reach the FileNest backend API on port 8000. Start the backend server to check AI provider status and process documents.
      </div>
    );
  }

  if (!caps) return null;

  if (caps.ai_configured) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
        <span className="inline-flex items-center gap-2 font-semibold">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          AI Studio Connected — Provider: <span className="uppercase">{caps.ai_provider}</span>
        </span>
        <span className="font-mono text-[11px] opacity-85">Model: {caps.ai_model}</span>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-5 dark:border-violet-500/30 dark:bg-violet-500/10">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
          <KeyRound className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            LLM API Key Not Configured — Setup Required
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            FileNest never generates fake AI responses and never exposes API keys in browser code. Add one of the supported provider keys to <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] dark:bg-navy-950">backend/.env</code> and restart the FastAPI server to enable live AI processing.
          </p>
          <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200 dark:border-slate-700">
            <div className="mb-1 flex items-center gap-1.5 text-slate-400">
              <Terminal className="h-3.5 w-3.5" /> backend/.env (choose any one provider)
            </div>
            <p><span className="text-indigo-400">OPENAI_API_KEY</span>=sk-...  <span className="text-slate-500"># or OpenAI-compatible OPENAI_BASE_URL</span></p>
            <p><span className="text-indigo-400">GEMINI_API_KEY</span>=AIza...</p>
            <p><span className="text-indigo-400">ANTHROPIC_API_KEY</span>=sk-ant-...</p>
          </div>
        </div>
      </div>
    </div>
  );
};
