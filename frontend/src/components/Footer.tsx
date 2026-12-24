import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Logo } from './Logo';

export const Footer: React.FC = () => (
  <footer className="mt-24 border-t border-zinc-200/80 bg-white dark:border-white/[0.07] dark:bg-carbon-950">
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-10 md:grid-cols-5">
        <div className="md:col-span-2">
          <Logo />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            Everything your files need in one focused workspace. Convert, compress, secure, archive, and optimize without clutter or hidden uploads.
          </p>
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700 dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-zinc-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Local-first processing • Zero fake stats
          </div>
        </div>

        <div>
          <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Studios
          </h4>
          <ul className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
            <li><Link to="/tools?category=pdf" className="hover:text-zinc-950 dark:hover:text-white">PDF Studio</Link></li>
            <li><Link to="/tools?category=image" className="hover:text-zinc-950 dark:hover:text-white">Image Studio</Link></li>
            <li><Link to="/tools?category=document" className="hover:text-zinc-950 dark:hover:text-white">Document Studio</Link></li>
            <li><Link to="/tools?category=utilities" className="hover:text-zinc-950 dark:hover:text-white">File Utilities</Link></li>
            <li><Link to="/tools?category=ai" className="hover:text-zinc-950 dark:hover:text-white">AI Studio</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Popular
          </h4>
          <ul className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
            <li><Link to="/tools/merge-pdf" className="hover:text-zinc-950 dark:hover:text-white">Merge PDF</Link></li>
            <li><Link to="/tools/compress-pdf" className="hover:text-zinc-950 dark:hover:text-white">Compress PDF</Link></li>
            <li><Link to="/tools/protect-pdf" className="hover:text-zinc-950 dark:hover:text-white">Protect PDF</Link></li>
            <li><Link to="/tools/image-compressor" className="hover:text-zinc-950 dark:hover:text-white">Image Compressor</Link></li>
            <li><Link to="/tools/create-zip" className="hover:text-zinc-950 dark:hover:text-white">Create ZIP</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Workspace
          </h4>
          <ul className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
            <li><Link to="/dashboard" className="hover:text-zinc-950 dark:hover:text-white">Dashboard</Link></li>
            <li><Link to="/batch" className="hover:text-zinc-950 dark:hover:text-white">Batch Processor</Link></li>
            <li><Link to="/tools" className="hover:text-zinc-950 dark:hover:text-white">All Tools</Link></li>
            <li><Link to="/about" className="hover:text-zinc-950 dark:hover:text-white">System & Privacy</Link></li>
          </ul>
        </div>
      </div>

      <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-zinc-100 pt-6 font-mono text-[11px] text-zinc-500 sm:flex-row dark:border-white/[0.06]">
        <p>© {new Date().getFullYear()} FileNest</p>
        <p>Press Ctrl+K / ⌘K anywhere to jump to a tool</p>
      </div>
    </div>
  </footer>
);
