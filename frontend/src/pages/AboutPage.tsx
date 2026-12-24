import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Info, Lock, Server, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../services/api';
import type { CapabilitiesResponse } from '../types';
import { formatBytes } from '../utils/format';

export const AboutPage: React.FC = () => {
  const [caps, setCaps] = useState<CapabilitiesResponse | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    api.capabilities().then(setCaps).catch(() => setOffline(true));
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 animate-fade-in space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          About FileNest
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Transparent, Privacy-First File Productivity
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-400">
          FileNest consolidates everyday PDF, image, Office document, batch, and AI workflows into one clean workspace. Every tool runs real processing logic — no fake progress bars, no fabricated compression stats, and no hidden cloud uploads.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="surface-card p-6">
          <ShieldCheck className="h-6 w-6 text-emerald-500" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">Browser Privacy Mode</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Standard image conversions, compression, resizing, and cropping run natively in your browser via HTML5 Canvas. Those files never leave your machine.
          </p>
        </div>
        <div className="surface-card p-6">
          <Lock className="h-6 w-6 text-indigo-500" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">Safe Backend Handling</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            FastAPI validates extensions and magic-byte signatures, blocks path traversal, processes jobs inside isolated temp folders deleted right after completion, and purges downloadable artifacts automatically.
          </p>
        </div>
      </div>

      <div className="surface-card p-6">
        <div className="mb-4 flex items-center gap-2">
          <Server className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Live Server Capabilities</h2>
        </div>

        {offline ? (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            Backend API is currently unreachable. Start the FastAPI server (`uvicorn app.main:app --port 8000`) to view live engine diagnostics.
          </p>
        ) : !caps ? (
          <p className="text-sm text-slate-500">Checking backend capabilities...</p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <StatusRow
                ok={caps.libreoffice_available}
                label="LibreOffice Headless"
                detail={
                  caps.libreoffice_available
                    ? 'Detected — high-fidelity Office conversion active'
                    : 'Not installed — using built-in Python renderers'
                }
              />
              <StatusRow
                ok={caps.ai_configured}
                label="AI Studio LLM Provider"
                detail={
                  caps.ai_configured
                    ? `${caps.ai_provider.toUpperCase()} (${caps.ai_model})`
                    : 'Not configured — add API key in backend/.env'
                }
              />
              <StatusRow
                ok
                label="Upload & Batch Limits"
                detail={`Max ${caps.max_file_size_mb} MB / file • ${caps.max_batch_files} files / batch`}
              />
              <StatusRow
                ok
                label="Temp Artifact Cleanup"
                detail={`${caps.active_artifacts} active (${formatBytes(caps.temp_storage_bytes)}) • TTL ${caps.artifact_ttl_minutes}m`}
              />
            </div>

            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600 dark:bg-navy-950 dark:text-slate-400">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
              <p>{caps.office_engine_note}</p>
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Cpu className="h-3.5 w-3.5" /> Architecture-Ready Planned Engines
              </h3>
              <div className="space-y-2">
                {caps.planned_features.map((pf) => (
                  <div key={pf.slug} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-4 py-2.5 text-xs dark:border-slate-700">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{pf.name}</span>
                    <span className="text-slate-500">{pf.requirement}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const StatusRow: React.FC<{ ok: boolean; label: string; detail: string }> = ({ ok, label, detail }) => (
  <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 p-3.5 dark:border-slate-700">
    {ok ? (
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
    ) : (
      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
    )}
    <div>
      <p className="text-xs font-semibold text-slate-900 dark:text-white">{label}</p>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{detail}</p>
    </div>
  </div>
);
