import React, { Suspense, useEffect, lazy } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ToolLayout } from '../components/ToolLayout';
import { getToolBySlug } from '../data/tools';
import { useRecentTools } from '../hooks/useRecentTools';

const ImageToPdfTool = lazy(() => import('../features/pdf/ImageToPdfTool').then((m) => ({ default: m.ImageToPdfTool })));
const PdfToImagesTool = lazy(() => import('../features/pdf/PdfToImagesTool').then((m) => ({ default: m.PdfToImagesTool })));
const MergePdfTool = lazy(() => import('../features/pdf/MergePdfTool').then((m) => ({ default: m.MergePdfTool })));
const SplitPdfTool = lazy(() => import('../features/pdf/SplitPdfTool').then((m) => ({ default: m.SplitPdfTool })));
const CompressPdfTool = lazy(() => import('../features/pdf/CompressPdfTool').then((m) => ({ default: m.CompressPdfTool })));
const RotatePdfTool = lazy(() => import('../features/pdf/RotatePdfTool').then((m) => ({ default: m.RotatePdfTool })));
const ReorderPdfTool = lazy(() => import('../features/pdf/ReorderPdfTool').then((m) => ({ default: m.ReorderPdfTool })));
const PdfToWordTool = lazy(() => import('../features/pdf/PdfToWordTool').then((m) => ({ default: m.PdfToWordTool })));
const WatermarkPdfTool = lazy(() => import('../features/pdf/WatermarkPdfTool').then((m) => ({ default: m.WatermarkPdfTool })));
const ProtectPdfTool = lazy(() => import('../features/pdf/ProtectPdfTool').then((m) => ({ default: m.ProtectPdfTool })));
const UnlockPdfTool = lazy(() => import('../features/pdf/UnlockPdfTool').then((m) => ({ default: m.UnlockPdfTool })));
const PageNumbersPdfTool = lazy(() => import('../features/pdf/PageNumbersPdfTool').then((m) => ({ default: m.PageNumbersPdfTool })));
const ExtractDeletePagesTool = lazy(() => import('../features/pdf/ExtractDeletePagesTool').then((m) => ({ default: m.ExtractDeletePagesTool })));

const ImageConvertTool = lazy(() => import('../features/image/ImageConvertTool').then((m) => ({ default: m.ImageConvertTool })));
const ImageCompressTool = lazy(() => import('../features/image/ImageCompressTool').then((m) => ({ default: m.ImageCompressTool })));
const ImageResizeTool = lazy(() => import('../features/image/ImageResizeTool').then((m) => ({ default: m.ImageResizeTool })));
const ImageCropTool = lazy(() => import('../features/image/ImageCropTool').then((m) => ({ default: m.ImageCropTool })));
const ImageEditorTool = lazy(() => import('../features/image/ImageEditorTool').then((m) => ({ default: m.ImageEditorTool })));
const SvgToImageTool = lazy(() => import('../features/image/SvgToImageTool').then((m) => ({ default: m.SvgToImageTool })));
const ImageAiPlannedTool = lazy(() => import('../features/image/ImageAiPlannedTool').then((m) => ({ default: m.ImageAiPlannedTool })));

const CreateZipTool = lazy(() => import('../features/utilities/CreateZipTool').then((m) => ({ default: m.CreateZipTool })));
const ExtractZipTool = lazy(() => import('../features/utilities/ExtractZipTool').then((m) => ({ default: m.ExtractZipTool })));
const DataConverterTool = lazy(() => import('../features/utilities/DataConverterTool').then((m) => ({ default: m.DataConverterTool })));
const Base64Tool = lazy(() => import('../features/utilities/Base64Tool').then((m) => ({ default: m.Base64Tool })));

const OfficeToPdfTool = lazy(() => import('../features/document/OfficeToPdfTool').then((m) => ({ default: m.OfficeToPdfTool })));
const PdfToTxtTool = lazy(() => import('../features/document/PdfToTxtTool').then((m) => ({ default: m.PdfToTxtTool })));
const TxtToPdfTool = lazy(() => import('../features/document/TxtToPdfTool').then((m) => ({ default: m.TxtToPdfTool })));
const MarkdownToPdfTool = lazy(() => import('../features/document/MarkdownToPdfTool').then((m) => ({ default: m.MarkdownToPdfTool })));

const AiSummarizerTool = lazy(() => import('../features/ai/AiSummarizerTool').then((m) => ({ default: m.AiSummarizerTool })));
const DocumentChatTool = lazy(() => import('../features/ai/DocumentChatTool').then((m) => ({ default: m.DocumentChatTool })));
const TopicExtractorTool = lazy(() => import('../features/ai/TopicExtractorTool').then((m) => ({ default: m.TopicExtractorTool })));
const ContextOptimizerTool = lazy(() => import('../features/ai/ContextOptimizerTool').then((m) => ({ default: m.ContextOptimizerTool })));

const ToolSpinner: React.FC = () => (
  <div className="surface-card flex items-center justify-center gap-2 py-20 text-sm text-slate-500">
    <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
    Loading tool workspace...
  </div>
);

export const ToolPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const tool = getToolBySlug(slug);
  const { recordTool } = useRecentTools();

  useEffect(() => {
    if (tool) {
      recordTool(tool.slug);
      document.title = `${tool.name} — FileNest`;
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    return () => {
      document.title = 'FileNest — Everything Your Files Need. In One Place.';
    };
  }, [tool, recordTool]);

  if (!tool) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Tool Not Found</h1>
        <p className="mt-2 text-sm text-slate-500">We couldn&apos;t find a tool matching &quot;{slug}&quot;.</p>
        <Link to="/tools" className="btn-primary mt-6">Browse All Tools</Link>
      </div>
    );
  }

  let body: React.ReactNode = null;
  switch (tool.slug) {
    case 'image-to-pdf': body = <ImageToPdfTool />; break;
    case 'pdf-to-images': body = <PdfToImagesTool />; break;
    case 'merge-pdf': body = <MergePdfTool />; break;
    case 'split-pdf': body = <SplitPdfTool />; break;
    case 'compress-pdf': body = <CompressPdfTool />; break;
    case 'rotate-pdf': body = <RotatePdfTool />; break;
    case 'reorder-pdf': body = <ReorderPdfTool />; break;
    case 'pdf-to-word': body = <PdfToWordTool />; break;
    case 'watermark-pdf': body = <WatermarkPdfTool />; break;
    case 'protect-pdf': body = <ProtectPdfTool />; break;
    case 'unlock-pdf': body = <UnlockPdfTool />; break;
    case 'page-numbers': body = <PageNumbersPdfTool />; break;
    case 'extract-pages': body = <ExtractDeletePagesTool mode="extract" />; break;
    case 'delete-pages': body = <ExtractDeletePagesTool mode="delete" />; break;
    case 'jpg-to-png':
    case 'png-to-jpg':
    case 'webp-converter':
    case 'image-converter': body = <ImageConvertTool tool={tool} />; break;
    case 'image-compressor': body = <ImageCompressTool />; break;
    case 'image-resizer': body = <ImageResizeTool />; break;
    case 'image-cropper': body = <ImageCropTool />; break;
    case 'image-editor': body = <ImageEditorTool />; break;
    case 'svg-to-image': body = <SvgToImageTool />; break;
    case 'create-zip': body = <CreateZipTool />; break;
    case 'extract-zip': body = <ExtractZipTool />; break;
    case 'data-converter': body = <DataConverterTool />; break;
    case 'base64-tool': body = <Base64Tool />; break;
    case 'ai-background-removal':
    case 'ai-image-upscaler': body = <ImageAiPlannedTool tool={tool} />; break;
    case 'word-to-pdf':
    case 'ppt-to-pdf':
    case 'excel-to-pdf': body = <OfficeToPdfTool tool={tool} />; break;
    case 'pdf-to-txt': body = <PdfToTxtTool />; break;
    case 'txt-to-pdf': body = <TxtToPdfTool />; break;
    case 'markdown-to-pdf': body = <MarkdownToPdfTool />; break;
    case 'ai-summarizer': body = <AiSummarizerTool />; break;
    case 'document-chat': body = <DocumentChatTool />; break;
    case 'topic-extractor': body = <TopicExtractorTool />; break;
    case 'context-optimizer': body = <ContextOptimizerTool />; break;
    default: body = <p className="text-sm text-slate-500">Tool interface unavailable.</p>;
  }

  return (
    <ToolLayout tool={tool}>
      <Suspense fallback={<ToolSpinner />}>{body}</Suspense>
    </ToolLayout>
  );
};
