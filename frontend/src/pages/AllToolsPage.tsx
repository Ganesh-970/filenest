import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Layers, Search, X } from 'lucide-react';
import { ToolCard } from '../components/ToolCard';
import { TOOLS } from '../data/tools';
import type { ToolCategory } from '../types';
import { cn } from '../utils/cn';

const FILTERS: Array<{ id: 'all' | ToolCategory; label: string }> = [
  { id: 'all', label: 'All Tools' },
  { id: 'pdf', label: 'PDF Studio' },
  { id: 'image', label: 'Image Studio' },
  { id: 'document', label: 'Document Studio' },
  { id: 'utilities', label: 'File Utilities' },
  { id: 'ai', label: 'AI Studio' },
];

export const AllToolsPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const initialCat = (params.get('category') as 'all' | ToolCategory) || 'all';
  const [category, setCategory] = useState<'all' | ToolCategory>(
    FILTERS.some((f) => f.id === initialCat) ? initialCat : 'all',
  );
  const [query, setQuery] = useState('');

  React.useEffect(() => {
    const c = (params.get('category') as 'all' | ToolCategory) || 'all';
    if (FILTERS.some((f) => f.id === c)) setCategory(c);
  }, [params]);

  const setFilter = (id: 'all' | ToolCategory) => {
    setCategory(id);
    if (id === 'all') setParams({});
    else setParams({ category: id });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((tool) => {
      if (category !== 'all' && tool.category !== category) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.shortDescription.toLowerCase().includes(q) ||
        tool.categoryLabel.toLowerCase().includes(q) ||
        tool.acceptedExtensions.some((e) => e.includes(q))
      );
    });
  }, [category, query]);

  const showHighlights = category === 'all' && !query.trim();
  const popular = TOOLS.filter((t) => t.popular);
  const recent = TOOLS.filter((t) => t.recentlyAdded);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 animate-fade-in">
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Directory
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
            All Tools
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
            Search across PDF, Image, Document, Utility, and AI studios — or press <kbd className="rounded border border-zinc-200 px-1 font-mono text-[11px] dark:border-white/[0.12]">Ctrl+K</kbd>.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools (e.g. protect, zip, svg)..."
            className="input-field pl-10 pr-9"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="mb-8 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              'rounded-xl border px-3.5 py-2 text-xs font-semibold',
              category === f.id
                ? 'border-zinc-950 bg-zinc-950 text-white shadow-sm dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:border-white/[0.09] dark:bg-carbon-900 dark:text-zinc-400 dark:hover:border-white/[0.2] dark:hover:text-white',
            )}
          >
            {f.label}
          </button>
        ))}
        <Link
          to="/batch"
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:border-zinc-300 dark:border-white/[0.1] dark:bg-carbon-900 dark:text-zinc-200"
        >
          <Layers className="h-3.5 w-3.5" />
          Batch Processor
        </Link>
      </div>

      {showHighlights && (
        <div className="mb-12 space-y-10">
          <section>
            <h2 className="mb-4 font-display text-lg font-bold text-zinc-950 dark:text-white">Popular</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {popular.slice(0, 4).map((t) => (
                <ToolCard key={t.slug} tool={t} compact />
              ))}
            </div>
          </section>

          <section>
            <h2 className="mb-4 font-display text-lg font-bold text-zinc-950 dark:text-white">Recently Added</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {recent.slice(0, 4).map((t) => (
                <ToolCard key={t.slug} tool={t} compact />
              ))}
            </div>
          </section>
        </div>
      )}

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
            {category === 'all' ? 'Complete Catalog' : FILTERS.find((f) => f.id === category)?.label}
          </h2>
          <span className="font-mono text-xs text-zinc-500">{filtered.length} tool(s)</span>
        </div>

        {filtered.length === 0 ? (
          <div className="surface-card p-12 text-center">
            <p className="text-base font-semibold text-zinc-950 dark:text-white">No tools match &quot;{query}&quot;</p>
            <p className="mt-1 text-sm text-zinc-500">Try searching for &quot;PDF&quot;, &quot;zip&quot;, &quot;svg&quot;, &quot;json&quot;, or &quot;protect&quot;.</p>
            <button onClick={() => { setQuery(''); setFilter('all'); }} className="btn-secondary mt-4">
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
