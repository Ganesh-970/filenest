import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Database,
  HardDrive,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SmartUploadCard } from '../components/SmartUploadCard';
import { ToolCard } from '../components/ToolCard';
import { ToolIcon } from '../components/ToolIcon';
import { getToolBySlug, TOOLS } from '../data/tools';
import { useRecentTools } from '../hooks/useRecentTools';
import { useToast } from '../hooks/useToast';
import { api } from '../services/api';
import type { DashboardSummary } from '../types';
import { formatBytes, formatReduction, formatRelativeDate } from '../utils/format';

export const DashboardPage: React.FC = () => {
  const toast = useToast();
  const { recentSlugs } = useRecentTools();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);

  const load = async () => {
    setLoading(true);
    setOffline(false);
    try {
      const data = await api.dashboard();
      setSummary(data);
    } catch {
      setOffline(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleClearHistory = async () => {
    if (!window.confirm('Clear all recorded processing history from SQLite?')) return;
    try {
      await api.clearHistory();
      toast.success('History cleared');
      load();
    } catch {
      toast.error('Could not clear history');
    }
  };

  const recentTools = recentSlugs
    .map((slug) => getToolBySlug(slug))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const popularTools = TOOLS.filter((t) => t.popular).slice(0, 4);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 animate-fade-in space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Workspace Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Live activity from your local FileNest SQLite database — zero fabricated analytics.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="btn-secondary !py-2 !px-3.5 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link to="/batch" className="btn-primary !py-2 !px-4 text-xs">
            Batch Studio <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {offline && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          Backend API is unreachable on port 8000. Client-side Image Studio tools still work in your browser, and history sync resumes when the FastAPI backend is running.
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          icon={Activity}
          label="Total Files Processed"
          value={summary ? String(summary.total_processed) : '0'}
          sub={summary ? `${summary.succeeded_count} succeeded • ${summary.failed_count} failed` : 'No jobs recorded yet'}
        />
        <KpiCard
          icon={Database}
          label="Bytes Saved"
          value={summary ? formatBytes(summary.total_bytes_saved) : '0 B'}
          sub={summary ? `From ${formatBytes(summary.total_input_bytes)} processed` : 'Actual compression savings'}
        />
        <KpiCard
          icon={HardDrive}
          label="Active Temp Storage"
          value={summary ? formatBytes(summary.temp_storage_bytes) : '0 B'}
          sub={summary ? `${summary.active_artifacts} active download(s) • auto-expires` : 'Local temporary artifacts'}
        />
        <KpiCard
          icon={CheckCircle2}
          label="Recently Opened Tools"
          value={String(recentTools.length)}
          sub="Tracked in browser storage"
        />
      </div>

      {/* Quick Upload */}
      <div className="surface-card p-6">
        <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Quick Smart Upload</h2>
        <SmartUploadCard size="compact" />
      </div>

      {/* Charts */}
      {summary && (summary.by_category.length > 0 || summary.daily_activity.length > 0) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="surface-card p-6">
            <h2 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">Operations by Studio</h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.by_category}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#6366f1" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="surface-card p-6">
            <h2 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">Daily Activity</h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.daily_activity}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#7c3aed" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Recently Used & Popular */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section>
          <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Recently Used Tools</h2>
          {recentTools.length === 0 ? (
            <div className="surface-card p-6 text-sm text-slate-500">
              Tools you open will appear here for quick access.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {recentTools.slice(0, 4).map((t) => (
                <Link key={t.slug} to={`/tools/${t.slug}`} className="surface-card-hover flex items-center gap-3 p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                    <ToolIcon name={t.icon} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{t.name}</p>
                    <p className="text-xs text-slate-500">{t.categoryLabel}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Popular Tools</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {popularTools.map((t) => (
              <ToolCard key={t.slug} tool={t} compact />
            ))}
          </div>
        </section>
      </div>

      {/* History Table */}
      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Processing History</h2>
            <p className="text-xs text-slate-500">Real job log stored locally in SQLite (metadata only, never document contents).</p>
          </div>
          {summary && summary.recent_operations.length > 0 && (
            <button onClick={handleClearHistory} className="btn-ghost text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400">
              <Trash2 className="h-3.5 w-3.5" /> Clear History
            </button>
          )}
        </div>

        {!summary || summary.recent_operations.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No operations recorded yet</p>
            <p className="mt-1 text-xs text-slate-500">Process a file with any tool and it will appear here automatically.</p>
            <Link to="/tools" className="btn-primary mt-4 !py-2 text-xs">
              Explore Tools
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-navy-950/80 dark:text-slate-400">
                <tr>
                  <th className="px-6 py-3">File</th>
                  <th className="px-4 py-3">Tool</th>
                  <th className="px-4 py-3">Sizes</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {summary.recent_operations.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-6 py-3.5">
                      <p className="max-w-[220px] truncate font-medium text-slate-900 dark:text-slate-100">
                        {entry.original_filename}
                      </p>
                      {entry.output_filename && (
                        <p className="max-w-[220px] truncate font-mono text-[11px] text-slate-400">
                          → {entry.output_filename}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{entry.tool_name}</span>
                      {entry.engine && <p className="font-mono text-[10px] text-slate-400">{entry.engine}</p>}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {formatBytes(entry.input_size_bytes)}
                      {entry.output_size_bytes != null && ` → ${formatBytes(entry.output_size_bytes)}`}
                      {entry.reduction_percent != null && entry.reduction_percent !== 0 && (
                        <span className="ml-1.5 text-emerald-600 dark:text-emerald-400">
                          ({formatReduction(entry.reduction_percent)})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {entry.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> Completed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                          <XCircle className="h-3 w-3" /> Failed
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right text-xs text-slate-500">
                      {formatRelativeDate(entry.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

const KpiCard: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub: string;
}> = ({ icon: Icon, label, value, sub }) => (
  <div className="surface-card p-5">
    <div className="flex items-center justify-between">
      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</span>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
        <Icon className="h-4 w-4" />
      </span>
    </div>
    <p className="mt-3 font-mono text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sub}</p>
  </div>
);
