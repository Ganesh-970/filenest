import React, { useEffect, useState } from 'react';
import { Download, Loader2, Lock } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { ApiError, triggerDownload, uploadWithProgress } from '../../services/api';
import { formatBytes } from '../../utils/format';

interface ZipInspect {
  filename: string;
  entry_count: number;
  total_uncompressed_bytes: number;
  entries: Array<{
    name: string;
    size_bytes: number;
    compressed_bytes: number;
    encrypted: boolean;
  }>;
}

export const ExtractZipTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<ZipInspect | null>(null);
  const [loading, setLoading] = useState(false);
  const [extracting, setExtracting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inspect = async (f: File) => {
    setFile(f);
    setInfo(null);
    setError(null);
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const data = await uploadWithProgress<ZipInspect>('/api/utilities/inspect-zip', fd);
      setInfo(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to inspect ZIP archive.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => f.name.toLowerCase().endsWith('.zip'));
    if (incoming) inspect(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const downloadEntry = async (entryName: string) => {
    if (!file) return;
    setExtracting(entryName);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('entry_name', entryName);
      const res = await uploadWithProgress<{ download_url: string; filename: string }>(
        '/api/utilities/extract-zip-entry',
        fd,
      );
      triggerDownload(res.download_url, res.filename);
      toast.success('Extracted', res.filename);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Extraction failed.');
    } finally {
      setExtracting(null);
    }
  };

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-5">
        {!file ? (
          <Dropzone
            accept=".zip,application/zip"
            acceptedExtensions={['.zip']}
            onFiles={(fs) => inspect(fs[0])}
            title="Upload a .ZIP archive to inspect & extract"
            subtitle="Safely lists archive entries with zip-slip protection and lets you download any file."
            buttonLabel="Select ZIP"
          />
        ) : loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-500">
            <Loader2 className="h-5 w-5 animate-spin" /> Reading archive directory…
          </div>
        ) : info ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-white/[0.08] dark:bg-carbon-950">
              <div>
                <p className="text-sm font-semibold text-zinc-950 dark:text-white">{info.filename}</p>
                <p className="font-mono text-xs text-zinc-500">
                  {info.entry_count} file(s) • {formatBytes(info.total_uncompressed_bytes)} uncompressed
                </p>
              </div>
              <button onClick={() => { setFile(null); setInfo(null); }} className="btn-secondary !px-3 !py-1.5 text-xs">
                Open Another
              </button>
            </div>

            <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-white/[0.06] dark:border-white/[0.08]">
              {info.entries.map((entry) => (
                <div key={entry.name} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {entry.name}
                    </p>
                    <p className="font-mono text-[11px] text-zinc-500">
                      {formatBytes(entry.size_bytes)} (compressed {formatBytes(entry.compressed_bytes)})
                    </p>
                  </div>
                  {entry.encrypted ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-1 font-mono text-[11px] text-amber-500">
                      <Lock className="h-3 w-3" /> Encrypted
                    </span>
                  ) : (
                    <button
                      onClick={() => downloadEntry(entry.name)}
                      disabled={extracting === entry.name}
                      className="btn-secondary shrink-0 !px-3 !py-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {extracting === entry.name ? 'Extracting…' : 'Extract'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
