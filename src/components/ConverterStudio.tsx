import React, { useState, useRef } from 'react';
import {
  Presentation,
  FileText,
  Image as ImageIcon,
  Files,
  FileSpreadsheet,
  Download,
  Loader2,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Layers,
  UploadCloud,
  FileCode,
  Eye,
  RefreshCw,
  FolderArchive,
  UserSquare2,
} from 'lucide-react';
import { PassportPhotoStudio } from './PassportPhotoStudio';
import {
  ConversionCategory,
  PdfToImagesOptions,
  PdfToPptOptions,
  ImageConvertOptions,
  ImagesToPdfOptions,
  ConversionResult,
  ConvertedPageImage,
} from '../types/converter';
import {
  convertPdfToImages,
  convertPdfToPptx,
  convertPdfToDocx,
} from '../lib/converters/pdfConverter';
import {
  convertPptxToPdf,
  convertDocxToPdf,
} from '../lib/converters/officeToPdfConverter';
import {
  convertImageFormat,
  convertImagesToPdf,
} from '../lib/converters/imageConverter';
import {
  extractImagesFromPptx,
  convertDataFormat,
  captureVideoFrame,
} from '../lib/converters/mediaDataConverter';
import { formatBytes, downloadBlob } from '../lib/utils';
import { createSamplePdf, createSampleImage, createSamplePptx } from '../lib/sampleFiles';
import JSZip from 'jszip';
import confetti from 'canvas-confetti';

export const ConverterStudio: React.FC = () => {
  const [activeTool, setActiveTool] = useState<ConversionCategory>('pdf_to_ppt');

  // Input files state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isConverting, setIsConverting] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Settings
  const [pdfToPptOptions, setPdfToPptOptions] = useState<PdfToPptOptions>({
    slideLayout: 'widescreen',
    quality: 0.92,
    scale: 1.8,
  });

  const [pdfToImgOptions, setPdfToImgOptions] = useState<PdfToImagesOptions>({
    format: 'jpeg',
    quality: 0.92,
    scale: 1.8,
  });

  const [imageOptions, setImageOptions] = useState<ImageConvertOptions>({
    targetFormat: 'jpeg',
    quality: 0.92,
    backgroundColor: '#ffffff',
  });

  const [imgToPdfOptions, setImgToPdfOptions] = useState<ImagesToPdfOptions>({
    pageSize: 'fit_image',
    orientation: 'auto',
    margin: 10,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setSelectedFiles([]);
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const handleToolChange = (tool: ConversionCategory) => {
    setActiveTool(tool);
    resetState();
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedFiles(Array.from(e.target.files));
      setResult(null);
      setError(null);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setSelectedFiles(Array.from(e.dataTransfer.files));
      setResult(null);
      setError(null);
    }
  };

  // Run Conversion
  const executeConversion = async () => {
    if (selectedFiles.length === 0) return;
    setIsConverting(true);
    setProgress(5);
    setError(null);

    try {
      let res: ConversionResult;

      switch (activeTool) {
        case 'pdf_to_ppt': {
          res = await convertPdfToPptx(selectedFiles[0], pdfToPptOptions, setProgress);
          break;
        }

        case 'pdf_to_images': {
          const pages = await convertPdfToImages(selectedFiles[0], pdfToImgOptions, setProgress);
          // Also bundle all pages into a zip for convenience
          const zip = new JSZip();
          pages.forEach((p) => {
            zip.file(p.filename, p.blob);
          });
          const zipBlob = await zip.generateAsync({ type: 'blob' });
          const baseName = selectedFiles[0].name.replace(/\.[^/.]+$/, '');

          res = {
            blob: zipBlob,
            filename: `${baseName}_pages_bundle.zip`,
            mimeType: 'application/zip',
            pageImages: pages,
            totalPages: pages.length,
            notes: `Rendered ${pages.length} page(s) at ${pdfToImgOptions.scale * 100}% DPI (${pdfToImgOptions.format.toUpperCase()})`,
          };
          break;
        }

        case 'image_format': {
          res = await convertImageFormat(selectedFiles[0], imageOptions, setProgress);
          break;
        }

        case 'images_to_pdf': {
          res = await convertImagesToPdf(selectedFiles, imgToPdfOptions, setProgress);
          break;
        }

        case 'pdf_to_text_docx': {
          res = await convertPdfToDocx(selectedFiles[0], setProgress);
          break;
        }

        case 'pptx_to_images': {
          res = await extractImagesFromPptx(selectedFiles[0], setProgress);
          break;
        }

        case 'pptx_to_pdf': {
          res = await convertPptxToPdf(selectedFiles[0], setProgress);
          break;
        }

        case 'docx_to_pdf': {
          res = await convertDocxToPdf(selectedFiles[0], setProgress);
          break;
        }

        case 'data_convert': {
          const isJson = selectedFiles[0].name.toLowerCase().endsWith('.json');
          res = await convertDataFormat(selectedFiles[0], isJson ? 'csv' : 'json');
          break;
        }

        case 'video_convert': {
          res = await captureVideoFrame(selectedFiles[0], 1, 'png');
          break;
        }

        default:
          throw new Error('Unsupported conversion type');
      }

      setResult(res);
      setProgress(100);

      confetti({
        particleCount: 50,
        spread: 70,
        origin: { y: 0.75 },
        colors: ['#38bdf8', '#34d399', '#a855f7'],
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      setIsConverting(false);
    }
  };

  // Quick sample loaders
  const loadSample = async (type: 'pdf' | 'png' | 'pptx') => {
    resetState();
    if (type === 'pdf') {
      const file = await createSamplePdf();
      setSelectedFiles([file]);
    } else if (type === 'png') {
      const file = await createSampleImage();
      setSelectedFiles([file]);
    } else {
      const file = await createSamplePptx();
      setSelectedFiles([file]);
    }
  };

  // File accept helper
  const getAcceptedExtensions = () => {
    switch (activeTool) {
      case 'pdf_to_ppt':
      case 'pdf_to_images':
      case 'pdf_to_text_docx':
        return '.pdf,application/pdf';
      case 'image_format':
        return '.png,.jpg,.jpeg,.webp,.avif,.gif,.svg,.bmp';
      case 'images_to_pdf':
        return '.png,.jpg,.jpeg,.webp,.avif,.bmp';
      case 'pptx_to_images':
      case 'pptx_to_pdf':
        return '.pptx,.ppt';
      case 'docx_to_pdf':
        return '.docx,.doc';
      case 'data_convert':
        return '.json,.csv';
      case 'video_convert':
        return '.mp4,.webm,.mov';
      default:
        return '*';
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Tool Selector Bar */}
      <div className="bg-surface/60 border border-border-subtle rounded-xl p-3 sm:p-4">
        <div className="flex items-center justify-between mb-3 px-1">
          <div>
            <h2 className="text-sm font-semibold text-ink">Universal Document & Media Converter</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Convert across PDF, PowerPoint, Image formats (PNG/JPEG/WebP), Word DOCX, and Data
            </p>
          </div>
        </div>

        {/* Segmented Tool Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {/* PDF to PPT */}
          <button
            type="button"
            onClick={() => handleToolChange('pdf_to_ppt')}
            className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
              activeTool === 'pdf_to_ppt'
                ? 'bg-elevated border-amber-500/60 text-ink shadow-sm'
                : 'bg-surface-alt border-border-subtle/80 text-ink-muted hover:text-ink-secondary hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <Presentation className="w-4 h-4 text-amber-400" />
              <span className="text-[10px] text-ink-subtle font-mono">PDF→PPTX</span>
            </div>
            <span className="text-xs font-semibold block text-ink">PDF to PowerPoint</span>
            <span className="text-[11px] text-ink-subtle block mt-0.5">Slides per page</span>
          </button>

          {/* PDF to Images */}
          <button
            type="button"
            onClick={() => handleToolChange('pdf_to_images')}
            className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
              activeTool === 'pdf_to_images'
                ? 'bg-elevated border-rose-500/60 text-ink shadow-sm'
                : 'bg-surface-alt border-border-subtle/80 text-ink-muted hover:text-ink-secondary hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <FileText className="w-4 h-4 text-rose-400" />
              <span className="text-[10px] text-ink-subtle font-mono">PDF→IMG</span>
            </div>
            <span className="text-xs font-semibold block text-ink">PDF to Images</span>
            <span className="text-[11px] text-ink-subtle block mt-0.5">JPG / PNG gallery</span>
          </button>

          {/* Image Cross-Converter (PNG to JPEG, etc) */}
          <button
            type="button"
            onClick={() => handleToolChange('image_format')}
            className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
              activeTool === 'image_format'
                ? 'bg-elevated border-emerald-500/60 text-ink shadow-sm'
                : 'bg-surface-alt border-border-subtle/80 text-ink-muted hover:text-ink-secondary hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <ImageIcon className="w-4 h-4 text-emerald-400" />
              <span className="text-[10px] text-ink-subtle font-mono">PNG↔JPG</span>
            </div>
            <span className="text-xs font-semibold block text-ink">PNG to JPEG / WebP</span>
            <span className="text-[11px] text-ink-subtle block mt-0.5">Any image format</span>
          </button>

          {/* Images to PDF */}
          <button
            type="button"
            onClick={() => handleToolChange('images_to_pdf')}
            className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
              activeTool === 'images_to_pdf'
                ? 'bg-elevated border-blue-500/60 text-ink shadow-sm'
                : 'bg-surface-alt border-border-subtle/80 text-ink-muted hover:text-ink-secondary hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <Files className="w-4 h-4 text-blue-400" />
              <span className="text-[10px] text-ink-subtle font-mono">IMG→PDF</span>
            </div>
            <span className="text-xs font-semibold block text-ink">Images to PDF</span>
            <span className="text-[11px] text-ink-subtle block mt-0.5">Multi-page document</span>
          </button>

          {/* PDF to Word DOCX */}
          <button
            type="button"
            onClick={() => handleToolChange('pdf_to_text_docx')}
            className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
              activeTool === 'pdf_to_text_docx'
                ? 'bg-elevated border-indigo-500/60 text-ink shadow-sm'
                : 'bg-surface-alt border-border-subtle/80 text-ink-muted hover:text-ink-secondary hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <FileSpreadsheet className="w-4 h-4 text-indigo-400" />
              <span className="text-[10px] text-ink-subtle font-mono">PDF→DOCX</span>
            </div>
            <span className="text-xs font-semibold block text-ink">PDF to Word (.docx)</span>
            <span className="text-[11px] text-ink-subtle block mt-0.5">Editable document</span>
          </button>

          {/* PPTX to Images */}
          <button
            type="button"
            onClick={() => handleToolChange('pptx_to_images')}
            className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
              activeTool === 'pptx_to_images'
                ? 'bg-elevated border-purple-500/60 text-ink shadow-sm'
                : 'bg-surface-alt border-border-subtle/80 text-ink-muted hover:text-ink-secondary hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <FolderArchive className="w-4 h-4 text-purple-400" />
              <span className="text-[10px] text-ink-subtle font-mono">PPTX→ZIP</span>
            </div>
            <span className="text-xs font-semibold block text-ink">Extract PPTX Media</span>
            <span className="text-[11px] text-ink-subtle block mt-0.5">Slide assets zip</span>
          </button>

          {/* PPTX to PDF */}
          <button
            type="button"
            onClick={() => handleToolChange('pptx_to_pdf')}
            className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
              activeTool === 'pptx_to_pdf'
                ? 'bg-elevated border-orange-500/60 text-ink shadow-sm'
                : 'bg-surface-alt border-border-subtle/80 text-ink-muted hover:text-ink-secondary hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <Presentation className="w-4 h-4 text-orange-400" />
              <span className="text-[10px] text-ink-subtle font-mono">PPTX→PDF</span>
            </div>
            <span className="text-xs font-semibold block text-ink">PowerPoint to PDF</span>
            <span className="text-[11px] text-ink-subtle block mt-0.5">Slides &amp; images to PDF</span>
          </button>

          {/* DOCX to PDF */}
          <button
            type="button"
            onClick={() => handleToolChange('docx_to_pdf')}
            className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
              activeTool === 'docx_to_pdf'
                ? 'bg-elevated border-cyan-500/60 text-ink shadow-sm'
                : 'bg-surface-alt border-border-subtle/80 text-ink-muted hover:text-ink-secondary hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <FileText className="w-4 h-4 text-cyan-400" />
              <span className="text-[10px] text-ink-subtle font-mono">DOCX→PDF</span>
            </div>
            <span className="text-xs font-semibold block text-ink">Word to PDF</span>
            <span className="text-[11px] text-ink-subtle block mt-0.5">Document to A4 PDF</span>
          </button>

          {/* Passport Photo */}
          <button
            type="button"
            onClick={() => handleToolChange('passport_photo')}
            className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between ${
              activeTool === 'passport_photo'
                ? 'bg-elevated border-accent text-ink shadow-sm'
                : 'bg-surface-alt border-border-subtle/80 text-ink-muted hover:text-ink-secondary hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <UserSquare2 className="w-4 h-4 text-accent" />
              <span className="text-[10px] text-ink-subtle font-mono">600×800</span>
            </div>
            <span className="text-xs font-semibold block text-ink">Passport Photo</span>
            <span className="text-[11px] text-ink-subtle block mt-0.5">Nigeria / ID &amp; 35×45mm</span>
          </button>
        </div>
      </div>

      {activeTool === 'passport_photo' ? (
        <PassportPhotoStudio />
      ) : (
        <>
      {/* Tool-specific Settings Bar */}
      <div className="p-4 bg-surface/40 border border-border-subtle rounded-xl flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-4 flex-wrap">
          {activeTool === 'pdf_to_ppt' && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-ink-muted">Slide Layout:</span>
                <select
                  value={pdfToPptOptions.slideLayout}
                  onChange={(e) =>
                    setPdfToPptOptions({
                      ...pdfToPptOptions,
                      slideLayout: e.target.value as any,
                    })
                  }
                  className="bg-surface-alt border border-border-subtle rounded px-2.5 py-1 text-ink text-xs"
                >
                  <option value="widescreen">16:9 Widescreen (Modern Slides)</option>
                  <option value="standard">4:3 Standard (Classic)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-ink-muted">Render Resolution:</span>
                <select
                  value={pdfToPptOptions.scale}
                  onChange={(e) =>
                    setPdfToPptOptions({
                      ...pdfToPptOptions,
                      scale: parseFloat(e.target.value),
                    })
                  }
                  className="bg-surface-alt border border-border-subtle rounded px-2.5 py-1 text-ink text-xs"
                >
                  <option value="1.5">Full HD (1080p equivalent)</option>
                  <option value="2.0">Ultra HD (High DPI Print)</option>
                  <option value="1.0">Standard 72 DPI</option>
                </select>
              </div>
            </>
          )}

          {activeTool === 'pdf_to_images' && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-ink-muted">Output Format:</span>
                <div className="flex items-center p-0.5 bg-surface-alt rounded border border-border-subtle">
                  <button
                    type="button"
                    onClick={() => setPdfToImgOptions({ ...pdfToImgOptions, format: 'jpeg' })}
                    className={`px-2.5 py-0.5 rounded text-xs transition-colors ${
                      pdfToImgOptions.format === 'jpeg' ? 'bg-elevated text-ink font-medium' : 'text-ink-muted'
                    }`}
                  >
                    JPEG (Small Size)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfToImgOptions({ ...pdfToImgOptions, format: 'png' })}
                    className={`px-2.5 py-0.5 rounded text-xs transition-colors ${
                      pdfToImgOptions.format === 'png' ? 'bg-elevated text-ink font-medium' : 'text-ink-muted'
                    }`}
                  >
                    PNG (Lossless)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfToImgOptions({ ...pdfToImgOptions, format: 'webp' })}
                    className={`px-2.5 py-0.5 rounded text-xs transition-colors ${
                      pdfToImgOptions.format === 'webp' ? 'bg-elevated text-ink font-medium' : 'text-ink-muted'
                    }`}
                  >
                    WebP (Modern)
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-ink-muted">Resolution DPI:</span>
                <select
                  value={pdfToImgOptions.scale}
                  onChange={(e) =>
                    setPdfToImgOptions({
                      ...pdfToImgOptions,
                      scale: parseFloat(e.target.value),
                    })
                  }
                  className="bg-surface-alt border border-border-subtle rounded px-2.5 py-1 text-ink text-xs"
                >
                  <option value="1.0">Standard 96 DPI</option>
                  <option value="1.5">Crisp 150 DPI (Recommended)</option>
                  <option value="2.0">Ultra Sharp 300 DPI</option>
                </select>
              </div>
            </>
          )}

          {activeTool === 'image_format' && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-ink-muted">Convert Into:</span>
                <div className="flex items-center p-0.5 bg-surface-alt rounded border border-border-subtle">
                  <button
                    type="button"
                    onClick={() => setImageOptions({ ...imageOptions, targetFormat: 'jpeg' })}
                    className={`px-3 py-1 rounded text-xs transition-colors ${
                      imageOptions.targetFormat === 'jpeg' ? 'bg-accent text-on-accent font-bold' : 'text-ink-muted'
                    }`}
                  >
                    JPEG / JPG
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageOptions({ ...imageOptions, targetFormat: 'png' })}
                    className={`px-3 py-1 rounded text-xs transition-colors ${
                      imageOptions.targetFormat === 'png' ? 'bg-accent text-on-accent font-bold' : 'text-ink-muted'
                    }`}
                  >
                    PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageOptions({ ...imageOptions, targetFormat: 'webp' })}
                    className={`px-3 py-1 rounded text-xs transition-colors ${
                      imageOptions.targetFormat === 'webp' ? 'bg-accent text-on-accent font-bold' : 'text-ink-muted'
                    }`}
                  >
                    WebP
                  </button>
                </div>
              </div>

              {imageOptions.targetFormat === 'jpeg' && (
                <div className="flex items-center gap-2">
                  <span className="text-ink-muted">Background Fill:</span>
                  <input
                    type="color"
                    value={imageOptions.backgroundColor}
                    onChange={(e) =>
                      setImageOptions({ ...imageOptions, backgroundColor: e.target.value })
                    }
                    className="w-6 h-6 rounded cursor-pointer border border-border-strong bg-transparent"
                    title="Background color for transparent areas"
                  />
                  <span className="text-ink-subtle font-mono text-[11px]">{imageOptions.backgroundColor}</span>
                </div>
              )}
            </>
          )}

          {activeTool === 'images_to_pdf' && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-ink-muted">Page Sizing:</span>
                <select
                  value={imgToPdfOptions.pageSize}
                  onChange={(e) =>
                    setImgToPdfOptions({
                      ...imgToPdfOptions,
                      pageSize: e.target.value as any,
                    })
                  }
                  className="bg-surface-alt border border-border-subtle rounded px-2.5 py-1 text-ink text-xs"
                >
                  <option value="fit_image">Auto-fit to Image Dimensions</option>
                  <option value="a4">Standard A4 Document</option>
                  <option value="letter">US Letter Document</option>
                </select>
              </div>
            </>
          )}

          {activeTool === 'pdf_to_text_docx' && (
            <span className="text-ink-secondary">
              Extracts text layer, headers, and paragraphs into a clean, editable <strong>.docx</strong> file.
            </span>
          )}

          {activeTool === 'pptx_to_images' && (
            <span className="text-ink-secondary">
              Scans <strong>ppt/media/</strong> and unpacks all photos and vector assets into a downloadable gallery & ZIP.
            </span>
          )}
        </div>

        {/* Quick Sample Button */}
        <div className="flex items-center gap-2">
          {activeTool.includes('pdf') && (
            <button
              type="button"
              disabled={isConverting}
              onClick={() => loadSample('pdf')}
              className="px-2.5 py-1 text-xs rounded bg-elevated hover:bg-active text-ink-secondary border border-border-strong/60 transition-colors flex items-center gap-1.5"
            >
              <Sparkles className="w-3 h-3 text-rose-400" />
              Try Sample PDF
            </button>
          )}
          {activeTool === 'image_format' && (
            <button
              type="button"
              disabled={isConverting}
              onClick={() => loadSample('png')}
              className="px-2.5 py-1 text-xs rounded bg-elevated hover:bg-active text-ink-secondary border border-border-strong/60 transition-colors flex items-center gap-1.5"
            >
              <Sparkles className="w-3 h-3 text-emerald-400" />
              Try Sample PNG
            </button>
          )}
          {activeTool === 'pptx_to_images' && (
            <button
              type="button"
              disabled={isConverting}
              onClick={() => loadSample('pptx')}
              className="px-2.5 py-1 text-xs rounded bg-elevated hover:bg-active text-ink-secondary border border-border-strong/60 transition-colors flex items-center gap-1.5"
            >
              <Sparkles className="w-3 h-3 text-amber-400" />
              Try Sample PPTX
            </button>
          )}
        </div>
      </div>

      {/* Converter Dropzone & Selection Area */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all duration-200 group ${
          selectedFiles.length > 0
            ? 'border-emerald-500/60 bg-emerald-500/5'
            : 'border-border-subtle bg-surface/40 hover:border-border-strong hover:bg-surface/70'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple={activeTool === 'images_to_pdf'}
          accept={getAcceptedExtensions()}
          className="hidden"
          onChange={handleFilesSelected}
        />

        <div className="max-w-md mx-auto flex flex-col items-center">
          <div className="w-12 h-12 rounded-xl bg-elevated border border-border-strong/60 flex items-center justify-center text-ink-secondary group-hover:text-emerald-400 group-hover:scale-105 transition-all mb-3">
            <UploadCloud className="w-6 h-6" />
          </div>

          {selectedFiles.length > 0 ? (
            <div>
              <span className="text-sm font-semibold text-ink block mb-1">
                {selectedFiles.length === 1
                  ? selectedFiles[0].name
                  : `${selectedFiles.length} files selected`}
              </span>
              <span className="text-xs text-ink-muted font-mono tabular-nums block mb-4">
                Total size: {formatBytes(selectedFiles.reduce((acc, f) => acc + f.size, 0))}
              </span>

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={isConverting}
                  onClick={(e) => {
                    e.stopPropagation();
                    executeConversion();
                  }}
                  className="px-5 py-2 text-xs font-semibold text-on-accent bg-accent hover:bg-accent-hover rounded-lg shadow-sm transition-colors flex items-center gap-2"
                >
                  {isConverting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Converting Document...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      Start Conversion Now
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isConverting}
                  onClick={(e) => {
                    e.stopPropagation();
                    resetState();
                  }}
                  className="px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink rounded-lg transition-colors"
                >
                  Change File
                </button>
              </div>
            </div>
          ) : (
            <div>
              <h3 className="text-base font-bold text-ink mb-1">
                Select or drop file to convert
              </h3>
              <p className="text-xs text-ink-muted mb-4">
                {activeTool === 'pdf_to_ppt' && 'Drop any PDF to convert into an editable PowerPoint presentation deck (.pptx)'}
                {activeTool === 'pdf_to_images' && 'Drop any PDF to render individual high-resolution PNG or JPG images for each page'}
                {activeTool === 'image_format' && 'Convert PNG to JPEG (pg to jpeg), JPEG to PNG, or any image to modern WebP'}
                {activeTool === 'images_to_pdf' && 'Select single or multiple images to merge into a clean multi-page PDF'}
                {activeTool === 'pdf_to_text_docx' && 'Convert PDF documents into editable Microsoft Word (.docx) files'}
                {activeTool === 'pptx_to_images' && 'Drop a PowerPoint presentation to extract all embedded high-res images'}
              </p>

              <button
                type="button"
                className="px-4 py-2 text-xs font-semibold text-on-accent bg-accent hover:bg-accent-hover rounded-lg transition-colors"
              >
                Browse File
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      {isConverting && (
        <div className="p-4 bg-surface border border-border-subtle rounded-xl space-y-2">
          <div className="flex justify-between items-center text-xs">
            <span className="text-ink-secondary flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
              Rendering and assembling target format...
            </span>
            <span className="font-mono tabular-nums text-emerald-400">{progress}%</span>
          </div>
          <div className="w-full h-2 bg-surface-alt rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-center gap-3">
          <span>Conversion failed: {error}</span>
        </div>
      )}

      {/* Conversion Result Display */}
      {result && (
        <div className="p-5 bg-surface/80 border border-emerald-500/40 rounded-xl space-y-5 animate-in fade-in duration-200">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-border-subtle">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-ink truncate max-w-sm sm:max-w-md">
                  {result.filename}
                </h3>
                <span className="text-xs text-ink-muted">
                  {result.notes} {result.blob && `· ${formatBytes(result.blob.size)}`}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {result.blob && (
                <button
                  type="button"
                  onClick={() => downloadBlob(result.blob!, result.filename)}
                  className="px-4 py-2 text-xs font-semibold text-on-accent bg-accent hover:bg-accent-hover rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  Download Converted File
                </button>
              )}
            </div>
          </div>

          {/* Page Image Gallery (for PDF-to-Images or PPTX-to-Images) */}
          {result.pageImages && result.pageImages.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span className="font-semibold text-ink-secondary">
                  Rendered Pages Gallery ({result.pageImages.length} pages)
                </span>
                <span>Download individual pages below or use main download button for complete ZIP</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 max-h-[460px] overflow-y-auto p-1">
                {result.pageImages.map((pImg) => (
                  <div
                    key={pImg.pageNumber}
                    className="border border-border-subtle bg-surface-alt rounded-lg overflow-hidden group hover:border-border-strong transition-colors flex flex-col justify-between"
                  >
                    <div className="p-2 flex items-center justify-between text-[11px] text-ink-muted border-b border-border-subtle bg-surface/50">
                      <span>Page {pImg.pageNumber}</span>
                      <span className="font-mono tabular-nums">{formatBytes(pImg.blob.size)}</span>
                    </div>

                    <div className="p-2 flex items-center justify-center min-h-[120px] bg-surface/30">
                      <img
                        src={pImg.dataUrl}
                        alt={`Page ${pImg.pageNumber}`}
                        className="max-h-[140px] max-w-full object-contain shadow-sm"
                      />
                    </div>

                    <div className="p-2 border-t border-border-subtle bg-surface/60 flex justify-end">
                      <button
                        type="button"
                        onClick={() => downloadBlob(pImg.blob, pImg.filename)}
                        className="px-2 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink bg-elevated hover:bg-active rounded transition-colors flex items-center gap-1"
                      >
                        <Download className="w-3 h-3 text-emerald-400" />
                        Save Page
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
};
