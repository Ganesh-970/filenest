import React, { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { ProcessResult } from '../../types';

const SAMPLE_MD = `# FileNest Quarterly Brief

> Everything Your Files Need. In One Place.

## Key Highlights

- **Zero clutter** across PDF, Image, Document, and AI workflows
- *Privacy-first* local image processing via HTML5 Canvas
- Inline code formatting like \`GET /api/capabilities\`

| Studio | Engine | Output |
| --- | --- | --- |
| PDF Studio | PyMuPDF + ReportLab | PDF / Images / DOCX |
| Image Studio | Canvas + Pillow | JPG / PNG / WEBP |
| Document Studio | LibreOffice / ReportLab | PDF / TXT |

\`\`\`python
def greet(workspace: str) -> str:
    return f"Welcome to {workspace}"
\`\`\`
`;

export const MarkdownToPdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [markdown, setMarkdown] = useState(SAMPLE_MD);
  const [pageSize, setPageSize] = useState<'a4' | 'letter'>('a4');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => /\.(md|markdown|txt)$/i.test(f.name));
    if (incoming) incoming.text().then(setMarkdown).catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConvert = async () => {
    if (!markdown.trim()) return;
    setProcessing(true);
    setError(null);
    setProgress(20);
    try {
      const fd = new FormData();
      fd.append('markdown', markdown);
      fd.append('page_size', pageSize);
      const res = await api.postProcess('/api/document/markdown-to-pdf', fd, setProgress);
      setResult(res);
      toast.success('Markdown converted', res.filename);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Markdown conversion failed.');
    } finally {
      setProcessing(false);
    }
  };

  if (result) return <ResultPanel result={result} onReset={() => setResult(null)} />;

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-5">
        <Dropzone
          accept=".md,.markdown,.txt"
          acceptedExtensions={['.md', '.markdown', '.txt']}
          onFiles={async (fs) => setMarkdown(await fs[0].text())}
          title="Upload a .MD file or edit Markdown below"
          subtitle="Supports headings, bold/italic, links, lists, blockquotes, fenced code blocks, and GFM tables."
          buttonLabel="Load .MD File"
          size="compact"
        />

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Markdown Editor</label>
            <div className="flex items-center gap-3">
              <select value={pageSize} onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter')} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-navy-950">
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
              </select>
              <button onClick={() => setMarkdown('')} className="text-xs text-slate-500 hover:underline">Clear</button>
            </div>
          </div>
          <textarea
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            className="input-field h-72 resize-y font-mono text-xs leading-relaxed"
          />
        </div>

        {processing && <ProgressBar value={progress} label="Rendering styled PDF..." />}

        <div className="flex justify-end gap-3">
          <button onClick={() => setMarkdown(SAMPLE_MD)} className="btn-secondary">Load Sample</button>
          <button onClick={handleConvert} disabled={processing || !markdown.trim()} className="btn-primary">
            <Play className="h-4 w-4" /> Convert Markdown to PDF
          </button>
        </div>
      </div>
    </div>
  );
};
