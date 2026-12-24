import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Command,
  Layers,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { SmartUploadCard } from '../components/SmartUploadCard';
import { ToolCard } from '../components/ToolCard';
import { CATEGORY_META, FAQS, TOOLS } from '../data/tools';
import type { ToolCategory } from '../types';
import { cn } from '../utils/cn';

const CATEGORY_ORDER: ToolCategory[] = ['pdf', 'image', 'document', 'utilities', 'ai'];

const ENGINES = [
  'PyMuPDF',
  'Pillow',
  'ReportLab',
  'python-docx',
  'python-pptx',
  'openpyxl',
  'LibreOffice',
  'Canvas API',
];

export const LandingPage: React.FC = () => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const liveCount = TOOLS.filter((t) => t.mode !== 'planned').length;
  const popularTools = TOOLS.filter((t) => t.popular).slice(0, 8);
  const newTools = TOOLS.filter((t) => t.recentlyAdded).slice(0, 4);

  return (
    <div className="animate-fade-in">
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-zinc-200/80 dark:border-white/[0.06]">
        <div className="pointer-events-none absolute inset-0 hero-grid" />
        <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pt-20 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3.5 py-1 font-mono text-[11px] font-medium text-zinc-600 shadow-sm dark:border-white/[0.1] dark:bg-carbon-900 dark:text-zinc-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {liveCount} working tools • 5 studios • local-first privacy
            </div>

            <h1 className="font-display text-4xl font-extrabold tracking-[-0.035em] text-zinc-950 sm:text-6xl sm:leading-[1.05] dark:text-white">
              Everything your files need.{' '}
              <span className="relative inline-block">
                <span className="relative z-10 text-zinc-500 dark:text-zinc-400">In one place.</span>
                <span className="absolute bottom-1 left-0 right-0 h-[3px] rounded-full bg-accent-500/70" />
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-zinc-600 sm:text-[17px] dark:text-zinc-400">
              Convert, compress, protect, archive, and optimize files from one calm workspace. Zero pop-ups, zero fake progress bars, real results.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link to="/tools" className="btn-primary !px-6 !py-3">
                Explore {liveCount} Tools
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/batch" className="btn-secondary !px-6 !py-3">
                <Layers className="h-4 w-4" />
                Batch Studio
              </Link>
            </div>
          </div>

          <div className="mx-auto mt-14 max-w-3xl">
            <SmartUploadCard size="large" />
          </div>

          {/* Engine Strip */}
          <div className="mx-auto mt-12 max-w-4xl">
            <p className="mb-3 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
              Powered by real local processing engines
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-mono text-xs text-zinc-500 dark:text-zinc-500">
              {ENGINES.map((name) => (
                <span key={name} className="transition-colors hover:text-zinc-900 dark:hover:text-zinc-200">
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* STUDIOS BENTO */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Five Studios
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
              Purpose-built workspaces
            </h2>
          </div>
          <p className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-500">
            <Command className="h-3.5 w-3.5" /> Press Ctrl+K / ⌘K to jump anywhere
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {CATEGORY_ORDER.map((catId) => {
            const meta = CATEGORY_META[catId];
            const count = TOOLS.filter((t) => t.category === catId && t.mode !== 'planned').length;
            return (
              <Link
                key={catId}
                to={`/tools?category=${catId}`}
                className="group surface-card-hover flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className={cn('h-2 w-2 rounded-full', meta.accentDot)} />
                    <span className="font-mono text-[11px] text-zinc-500">{count} tools</span>
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-zinc-950 dark:text-white">
                    {meta.label}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                    {meta.description}
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-zinc-500 group-hover:text-zinc-950 dark:group-hover:text-white">
                  Browse <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* NEWLY ADDED */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent-600 dark:text-accent-400">
              Just Added
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
              Fresh tools in the workspace
            </h2>
          </div>
          <Link to="/tools" className="text-xs font-semibold text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white">
            View all →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {newTools.map((tool) => (
            <ToolCard key={tool.slug} tool={tool} />
          ))}
        </div>
      </section>

      {/* POPULAR */}
      <section className="border-y border-zinc-200/80 bg-zinc-100/50 py-16 dark:border-white/[0.06] dark:bg-white/[0.015]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Daily Essentials
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
                Most used tools
              </h2>
            </div>
            <Link to="/tools" className="btn-secondary !px-4 !py-2 text-xs">
              Browse Full Catalog <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {popularTools.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS + PRIVACY */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {[
            { num: '01', icon: Upload, title: 'Drop or pick a file', body: 'Smart Upload detects the format and opens the right studio with your file pre-loaded.' },
            { num: '02', icon: SlidersHorizontal, title: 'Tune exact controls', body: 'Preview thumbnails, drag crop frames, apply AES-256 passwords, or compare compression live.' },
            { num: '03', icon: Trash2, title: 'Export & auto-clean', body: 'Download single files or batch ZIPs. Server temp workspaces delete immediately after each job.' },
          ].map((s) => (
            <div key={s.num} className="surface-card p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-800 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-100">
                  <s.icon className="h-[18px] w-[18px]" />
                </span>
                <span className="font-mono text-xs text-zinc-400">{s.num}</span>
              </div>
              <h3 className="mt-5 font-display text-base font-bold text-zinc-950 dark:text-white">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">{s.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="surface-card p-8">
            <ShieldCheck className="h-6 w-6 text-emerald-500" />
            <h3 className="mt-4 font-display text-xl font-bold text-zinc-950 dark:text-white">
              Local-first privacy architecture
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              Image editing, compression, SVG rasterization, JSON/CSV formatting, and Base64 utilities run right inside your browser with zero network upload.
            </p>
          </div>
          <div className="surface-card p-8">
            <Lock className="h-6 w-6 text-accent-500" />
            <h3 className="mt-4 font-display text-xl font-bold text-zinc-950 dark:text-white">
              Strict validation & zero fake metrics
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              Every upload passes extension and magic-byte header checks, filename sanitization, and real byte-level reporting. AI tools stay cleanly gated until you supply an API key.
            </p>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-4 pb-8 sm:px-6 lg:px-8">
        <h2 className="mb-6 font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Common questions
        </h2>
        <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-white/[0.06] dark:border-white/[0.08] dark:bg-carbon-900">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="accordion-row flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-zinc-950 dark:text-zinc-100"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200',
                      isOpen && 'rotate-180 text-zinc-950 dark:text-white',
                    )}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
