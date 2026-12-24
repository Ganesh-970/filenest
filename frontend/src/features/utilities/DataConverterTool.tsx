import React, { useEffect, useState } from 'react';
import { Copy, Download, Minimize2, Sparkles } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { triggerDownload } from '../../services/api';

function csvToJson(csvText: string): unknown[] {
  const lines = csvText.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) return [];
  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQuotes = !inQuotes;
      else if (ch === ',' && !inQuotes) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  };
  const headers = parseLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const vals = parseLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h || `col_${i + 1}`] = (vals[i] ?? '').trim(); });
    return obj;
  });
}

function jsonToCsv(data: unknown): string {
  const rows = Array.isArray(data) ? data : [data];
  if (rows.length === 0) return '';
  const keys = Array.from(
    new Set(rows.flatMap((r) => (r && typeof r === 'object' ? Object.keys(r as Record<string, unknown>) : []))),
  );
  const esc = (v: unknown) => {
    const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.map(esc).join(','), ...rows.map((r) => keys.map((k) => esc((r as Record<string, unknown>)[k])).join(','))].join('\n');
}

export const DataConverterTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [input, setInput] = useState('[\n  { "name": "FileNest", "studio": "PDF", "local": true },\n  { "name": "FileNest", "studio": "Image", "local": true }\n]');
  const [output, setOutput] = useState('');
  const [outExt, setOutExt] = useState<'json' | 'csv'>('json');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => /\.(json|csv)$/i.test(f.name));
    if (incoming) incoming.text().then(setInput).catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runAction = (kind: 'prettify' | 'minify' | 'json2csv' | 'csv2json') => {
    setError(null);
    try {
      if (kind === 'prettify') {
        const parsed = JSON.parse(input);
        setOutput(JSON.stringify(parsed, null, 2));
        setOutExt('json');
      } else if (kind === 'minify') {
        const parsed = JSON.parse(input);
        setOutput(JSON.stringify(parsed));
        setOutExt('json');
      } else if (kind === 'json2csv') {
        const parsed = JSON.parse(input);
        setOutput(jsonToCsv(parsed));
        setOutExt('csv');
      } else {
        setOutput(JSON.stringify(csvToJson(input), null, 2));
        setOutExt('json');
      }
      toast.success('Converted locally');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON or CSV input.');
    }
  };

  const downloadOutput = () => {
    if (!output) return;
    const blob = new Blob([output], { type: outExt === 'csv' ? 'text/csv' : 'application/json' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `filenest_converted.${outExt}`);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-5">
        <Dropzone
          accept=".json,.csv,application/json,text/csv"
          acceptedExtensions={['.json', '.csv']}
          onFiles={async (fs) => setInput(await fs[0].text())}
          title="Load a .JSON or .CSV file (or paste directly below)"
          buttonLabel="Load File"
          size="compact"
        />

        <div className="flex flex-wrap gap-2">
          <button onClick={() => runAction('prettify')} className="btn-primary !px-3.5 !py-2 text-xs">
            <Sparkles className="h-3.5 w-3.5" /> Prettify JSON
          </button>
          <button onClick={() => runAction('minify')} className="btn-secondary !px-3.5 !py-2 text-xs">
            <Minimize2 className="h-3.5 w-3.5" /> Minify JSON
          </button>
          <button onClick={() => runAction('json2csv')} className="btn-secondary !px-3.5 !py-2 text-xs">
            JSON → CSV
          </button>
          <button onClick={() => runAction('csv2json')} className="btn-secondary !px-3.5 !py-2 text-xs">
            CSV → JSON
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Input</label>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="input-field h-72 resize-y font-mono text-xs leading-relaxed"
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Output (.{outExt})</label>
              <div className="flex gap-2">
                <button
                  disabled={!output}
                  onClick={async () => {
                    await navigator.clipboard.writeText(output);
                    toast.success('Copied output');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-950 disabled:opacity-40 dark:text-zinc-400 dark:hover:text-white"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
                <button
                  disabled={!output}
                  onClick={downloadOutput}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accent-600 disabled:opacity-40 dark:text-accent-400"
                >
                  <Download className="h-3 w-3" /> Download
                </button>
              </div>
            </div>
            <textarea
              readOnly
              value={output}
              placeholder="Click an action above to transform your data…"
              className="input-field h-72 resize-y font-mono text-xs leading-relaxed"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
