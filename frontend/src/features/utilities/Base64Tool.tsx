import React, { useEffect, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { triggerDownload } from '../../services/api';
import { cn } from '../../utils/cn';

export const Base64Tool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [tab, setTab] = useState<'encode' | 'decode'>('encode');
  const [encoded, setEncoded] = useState('');
  const [dataUri, setDataUri] = useState('');
  const [decodeInput, setDecodeInput] = useState('');
  const [outName, setOutName] = useState('decoded_file.bin');
  const [error, setError] = useState<string | null>(null);

  const encodeFile = (f: File) => {
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      setDataUri(res);
      const comma = res.indexOf(',');
      setEncoded(comma >= 0 ? res.slice(comma + 1) : res);
      toast.success('Encoded locally', f.name);
    };
    reader.readAsDataURL(f);
  };

  useEffect(() => {
    const incoming = consumePendingFiles()[0];
    if (incoming) encodeFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDecodeDownload = () => {
    setError(null);
    try {
      const raw = decodeInput.trim();
      if (!raw) return;
      let b64 = raw;
      let mime = 'application/octet-stream';
      const match = raw.match(/^data:([^;,]+);base64,(.*)$/s);
      if (match) {
        mime = match[1];
        b64 = match[2];
      }
      const binary = atob(b64.replace(/\s+/g, ''));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: mime });
      const url = URL.createObjectURL(blob);
      triggerDownload(url, outName || 'decoded_file.bin');
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast.success('Decoded & downloaded', outName);
    } catch {
      setError('Invalid Base64 string. Please check for truncated or unsupported characters.');
    }
  };

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-5">
        <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-1 dark:border-white/[0.08] dark:bg-carbon-950">
          {(['encode', 'decode'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                'rounded-lg px-4 py-1.5 text-xs font-semibold capitalize',
                tab === t
                  ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200',
              )}
            >
              {t === 'encode' ? 'File → Base64' : 'Base64 → File'}
            </button>
          ))}
        </div>

        {tab === 'encode' ? (
          <div className="space-y-4">
            <Dropzone
              onFiles={(fs) => encodeFile(fs[0])}
              title="Drop any file to encode as Base64"
              subtitle="Runs completely locally inside your browser."
              buttonLabel="Select File"
              size="compact"
            />
            {encoded && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(encoded);
                      toast.success('Copied raw Base64');
                    }}
                    className="btn-primary !px-3.5 !py-2 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy Base64
                  </button>
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(dataUri);
                      toast.success('Copied Data URI');
                    }}
                    className="btn-secondary !px-3.5 !py-2 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy Data URI
                  </button>
                </div>
                <textarea readOnly value={dataUri} className="input-field h-56 resize-y font-mono text-xs break-all" />
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="max-w-xs">
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Output Filename</label>
              <input value={outName} onChange={(e) => setOutName(e.target.value)} className="input-field font-mono" />
            </div>
            <textarea
              value={decodeInput}
              onChange={(e) => setDecodeInput(e.target.value)}
              placeholder="Paste raw Base64 or a full data:image/png;base64,... URI here"
              className="input-field h-56 resize-y font-mono text-xs"
            />
            <div className="flex justify-end">
              <button onClick={handleDecodeDownload} disabled={!decodeInput.trim()} className="btn-primary">
                <Download className="h-4 w-4" /> Decode & Download File
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
