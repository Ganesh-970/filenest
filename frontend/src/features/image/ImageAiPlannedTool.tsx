import React from 'react';
import { Link } from 'react-router-dom';
import { Cpu, ArrowRight } from 'lucide-react';
import type { ToolDefinition } from '../../types';

export const ImageAiPlannedTool: React.FC<{ tool: ToolDefinition }> = ({ tool }) => {
  const isBg = tool.slug === 'ai-background-removal';
  return (
    <div className="surface-card p-8 text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
        <Cpu className="h-7 w-7" />
      </div>
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">
        {tool.name} — Processing Engine Not Configured
      </h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        FileNest never simulates AI results. This tool slot is architecturally prepared, but requires a real inference backend before it can process images.
      </p>
      <div className="mx-auto mt-6 max-w-xl rounded-xl border border-slate-200 bg-slate-50 p-4 text-left font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-300">
        {isBg ? (
          <>
            <p className="font-semibold text-indigo-600 dark:text-indigo-400"># Recommended Engine Setup</p>
            <p className="mt-1">pip install rembg onnxruntime</p>
            <p className="mt-1 text-slate-500"># Or wire a remove.bg / Cloudflare / fal.ai API key in backend/.env</p>
          </>
        ) : (
          <>
            <p className="font-semibold text-indigo-600 dark:text-indigo-400"># Recommended Engine Setup</p>
            <p className="mt-1"># Connect a Real-ESRGAN GPU worker or external super-resolution API</p>
            <p className="mt-1 text-slate-500"># Register handler inside backend/app/processors/image/</p>
          </>
        )}
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link to="/tools/image-compressor" className="btn-secondary">
          Try Image Compressor
        </Link>
        <Link to="/tools/image-resizer" className="btn-primary">
          Open Image Resizer <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
};
