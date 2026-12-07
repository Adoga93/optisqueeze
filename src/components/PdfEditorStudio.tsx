import React, { useState, useRef, useEffect, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import {
  MousePointer,
  Type,
  Eraser,
  Square,
  PenTool,
  Pencil,
  Highlighter,
  Undo2,
  Trash2,
  Download,
  ChevronLeft,
  ChevronRight,
  UploadCloud,
  Check,
  Calendar,
  Loader2,
  ShieldCheck,
  Minimize2,
  X,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  EditorTool,
  PdfAnnotation,
  TextAnnotation,
  BoxAnnotation,
  SignatureAnnotation,
  StrokeAnnotation,
  exportEditedPdf,
} from '../lib/converters/pdfEditor';
import { downloadBlob, formatBytes } from '../lib/utils';
import { createSamplePdf } from '../lib/sampleFiles';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

interface PdfEditorStudioProps {
  onSendToCompressor?: (file: File) => void;
}

export const PdfEditorStudio: React.FC<PdfEditorStudioProps> = ({ onSendToCompressor }) => {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(0); // 0-indexed
  const [deletedPages, setDeletedPages] = useState<Set<number>>(new Set());

  const [activeTool, setActiveTool] = useState<EditorTool>('select');
  const [textColor, setTextColor] = useState<string>('#111111');
  const [fontSize, setFontSize] = useState<number>(14);
  const [flattenWhiteouts, setFlattenWhiteouts] = useState<boolean>(true);

  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [savedSignature, setSavedSignature] = useState<string | null>(null);

  // Signature modal
  const [showSigModal, setShowSigModal] = useState<boolean>(false);
  const [sigTab, setSigTab] = useState<'draw' | 'type' | 'upload'>('draw');
  const [typedSig, setTypedSig] = useState<string>('');
  const [sigColor, setSigColor] = useState<string>('#111827');
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const isSigDrawingRef = useRef<boolean>(false);

  // Page canvas & drawing interaction
  const pageCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sigUploadRef = useRef<HTMLInputElement>(null);

  const [draftBox, setDraftBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [draftStroke, setDraftStroke] = useState<{ x: number; y: number }[] | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const moveStateRef = useRef<{
    id: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportedResult, setExportedResult] = useState<{ blob: Blob; filename: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPdfFile = useCallback(async (file: File) => {
    setError(null);
    setExportedResult(null);
    setAnnotations([]);
    setDeletedPages(new Set());
    setSelectedId(null);
    setCurrentPage(0);

    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const doc = await pdfjsLib.getDocument({
        data,
        cMapUrl: 'https://unpkg.com/pdfjs-dist@6.4.299/cmaps/',
        cMapPacked: true,
      }).promise;
      setPdfFile(file);
      setPdfDoc(doc);
      setNumPages(doc.numPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load PDF.');
    }
  }, []);

  // Render active page to canvas
  useEffect(() => {
    if (!pdfDoc || !pageCanvasRef.current) return;
    let cancelled = false;

    const renderPage = async () => {
      const page = await pdfDoc.getPage(currentPage + 1);
      if (cancelled || !pageCanvasRef.current) return;
      const viewport = page.getViewport({ scale: 1.6 });
      const canvas = pageCanvasRef.current;
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    };

    renderPage();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage]);

  // Keyboard Delete for selected annotation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!selectedId) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        setAnnotations((prev) => prev.filter((a) => a.id !== selectedId));
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId]);

  const getNormCoords = (clientX: number, clientY: number) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const addTextAt = (x: number, y: number, initialText = 'Type here') => {
    const id = `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const item: TextAnnotation = {
      id,
      type: 'text',
      pageIndex: currentPage,
      x: Math.min(0.85, x),
      y: Math.min(0.92, y),
      text: initialText,
      fontSize,
      color: textColor,
    };
    setAnnotations((prev) => [...prev, item]);
    setSelectedId(id);
    setActiveTool('select');
  };

  const placeSignatureAt = (x: number, y: number, dataUrl: string) => {
    const id = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const w = 0.24;
    const h = 0.09;
    const item: SignatureAnnotation = {
      id,
      type: 'signature',
      pageIndex: currentPage,
      x: Math.max(0, Math.min(1 - w, x - w / 2)),
      y: Math.max(0, Math.min(1 - h, y - h / 2)),
      width: w,
      height: h,
      dataUrl,
    };
    setAnnotations((prev) => [...prev, item]);
    setSelectedId(id);
    setActiveTool('select');
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== overlayRef.current) return;
    const pt = getNormCoords(e.clientX, e.clientY);

    if (activeTool === 'select') {
      setSelectedId(null);
      return;
    }

    if (activeTool === 'text') {
      addTextAt(pt.x, pt.y);
      return;
    }

    if (activeTool === 'signature') {
      if (savedSignature) {
        placeSignatureAt(pt.x, pt.y, savedSignature);
      } else {
        setShowSigModal(true);
      }
      return;
    }

    if (activeTool === 'whiteout' || activeTool === 'redact') {
      dragStartRef.current = pt;
      setDraftBox({ x: pt.x, y: pt.y, w: 0, h: 0 });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'pen' || activeTool === 'highlight') {
      setDraftStroke([pt]);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getNormCoords(e.clientX, e.clientY);

    if (moveStateRef.current) {
      const m = moveStateRef.current;
      const dx = pt.x - m.startX;
      const dy = pt.y - m.startY;
      setAnnotations((prev) =>
        prev.map((a) => {
          if (a.id !== m.id) return a;
          if (m.mode === 'move' && 'x' in a && 'y' in a) {
            return {
              ...a,
              x: Math.max(0, Math.min(0.95, m.origX + dx)),
              y: Math.max(0, Math.min(0.95, m.origY + dy)),
            };
          }
          if (m.mode === 'resize' && 'width' in a && 'height' in a) {
            return {
              ...a,
              width: Math.max(0.03, Math.min(1 - a.x, m.origW + dx)),
              height: Math.max(0.015, Math.min(1 - a.y, m.origH + dy)),
            };
          }
          return a;
        })
      );
      return;
    }

    if (dragStartRef.current && (activeTool === 'whiteout' || activeTool === 'redact')) {
      const start = dragStartRef.current;
      setDraftBox({
        x: Math.min(start.x, pt.x),
        y: Math.min(start.y, pt.y),
        w: Math.abs(pt.x - start.x),
        h: Math.abs(pt.y - start.y),
      });
      return;
    }

    if (draftStroke && (activeTool === 'pen' || activeTool === 'highlight')) {
      setDraftStroke((prev) => (prev ? [...prev, pt] : [pt]));
    }
  };

  const handleOverlayPointerUp = () => {
    if (moveStateRef.current) {
      moveStateRef.current = null;
      return;
    }

    if (dragStartRef.current && draftBox && (activeTool === 'whiteout' || activeTool === 'redact')) {
      if (draftBox.w > 0.01 && draftBox.h > 0.008) {
        const id = `box_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const box: BoxAnnotation = {
          id,
          type: 'whiteout',
          pageIndex: currentPage,
          x: draftBox.x,
          y: draftBox.y,
          width: draftBox.w,
          height: draftBox.h,
          color: activeTool === 'redact' ? '#111111' : '#ffffff',
        };
        setAnnotations((prev) => [...prev, box]);
        setSelectedId(id);
      }
      dragStartRef.current = null;
      setDraftBox(null);
      return;
    }

    if (draftStroke && (activeTool === 'pen' || activeTool === 'highlight')) {
      if (draftStroke.length >= 2) {
        const id = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const stroke: StrokeAnnotation = {
          id,
          type: 'stroke',
          pageIndex: currentPage,
          points: draftStroke,
          color: activeTool === 'highlight' ? '#facc15' : textColor,
          lineWidth: activeTool === 'highlight' ? 14 : 2.2,
          opacity: activeTool === 'highlight' ? 0.38 : 1,
        };
        setAnnotations((prev) => [...prev, stroke]);
      }
      setDraftStroke(null);
    }
  };

  // Signature pad helpers
  const startSigDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    isSigDrawingRef.current = true;
    ctx.strokeStyle = sigColor;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height
    );
  };

  const moveSigDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isSigDrawingRef.current || !sigCanvasRef.current) return;
    const canvas = sigCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height
    );
    ctx.stroke();
  };

  const endSigDraw = () => {
    isSigDrawingRef.current = false;
  };

  const clearSigPad = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const saveDrawnOrTypedSignature = () => {
    if (sigTab === 'draw' && sigCanvasRef.current) {
      const dataUrl = sigCanvasRef.current.toDataURL('image/png');
      setSavedSignature(dataUrl);
      setShowSigModal(false);
      placeSignatureAt(0.5, 0.72, dataUrl);
      return;
    }
    if (sigTab === 'type' && typedSig.trim()) {
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 160;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = sigColor;
        ctx.font = 'italic 58px "Instrument Serif", Georgia, serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(typedSig.trim(), 20, 82);
        const dataUrl = canvas.toDataURL('image/png');
        setSavedSignature(dataUrl);
        setShowSigModal(false);
        placeSignatureAt(0.5, 0.72, dataUrl);
      }
    }
  };

  const handleSigUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSavedSignature(reader.result);
        setShowSigModal(false);
        placeSignatureAt(0.5, 0.72, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExport = async () => {
    if (!pdfFile) return;
    setIsExporting(true);
    setExportProgress(5);
    setError(null);
    try {
      const res = await exportEditedPdf(pdfFile, {
        annotations,
        deletedPages,
        flattenWhiteouts,
        onProgress: setExportProgress,
      });
      setExportedResult({ blob: res.blob, filename: res.filename });
      confetti({
        particleCount: 45,
        spread: 65,
        origin: { y: 0.75 },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  const pageAnnotations = annotations.filter((a) => a.pageIndex === currentPage);
  const selectedAnnotation = annotations.find((a) => a.id === selectedId) || null;

  if (!pdfFile) {
    return (
      <div className="space-y-6">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f && f.name.toLowerCase().endsWith('.pdf')) loadPdfFile(f);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-border-strong hover:border-accent/60 bg-surface rounded-2xl p-10 text-center cursor-pointer transition-all"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) loadPdfFile(f);
              e.target.value = '';
            }}
          />
          <div className="w-12 h-12 rounded-2xl bg-elevated border border-border-subtle flex items-center justify-center mx-auto mb-4 text-accent">
            <UploadCloud className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold text-ink mb-1.5">
            Open a PDF to sign, erase lines, or annotate
          </h2>
          <p className="text-xs text-ink-muted max-w-md mx-auto mb-5">
            Add handwritten or typed signatures, whiteout/redact lines, fill forms with text, highlight, or delete pages — 100% locally in your browser.
          </p>
          <div className="flex items-center justify-center gap-2.5 flex-wrap">
            <button
              type="button"
              className="px-5 py-2.5 text-xs font-semibold text-on-accent bg-accent hover:bg-accent-hover rounded-xl shadow-sm transition-colors"
            >
              Select PDF File
            </button>
            <button
              type="button"
              onClick={async (e) => {
                e.stopPropagation();
                const sample = await createSamplePdf();
                loadPdfFile(sample);
              }}
              className="px-4 py-2.5 text-xs font-medium text-ink bg-elevated hover:bg-active border border-border-subtle rounded-xl transition-colors flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              Try Sample PDF
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Editor Toolbar */}
      <div className="bg-surface border border-border-subtle rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'select', label: 'Select', icon: MousePointer },
              { id: 'signature', label: 'Sign', icon: PenTool },
              { id: 'whiteout', label: 'Erase Line', icon: Eraser },
              { id: 'redact', label: 'Redact', icon: Square },
              { id: 'text', label: 'Add Text', icon: Type },
              { id: 'pen', label: 'Draw', icon: Pencil },
              { id: 'highlight', label: 'Highlight', icon: Highlighter },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.id === 'signature' && !savedSignature) {
                    setShowSigModal(true);
                  } else {
                    setActiveTool(t.id);
                  }
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all ${
                  active
                    ? 'bg-accent text-on-accent shadow-xs'
                    : 'bg-surface-alt text-ink-secondary hover:text-ink border border-border-subtle'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}

          {savedSignature && (
            <button
              type="button"
              onClick={() => setShowSigModal(true)}
              className="px-2 py-1.5 rounded-lg text-[11px] font-medium text-ink-muted hover:text-ink bg-elevated border border-border-subtle"
              title="Change saved signature"
            >
              New Sig
            </button>
          )}

          <div className="h-5 w-px bg-border-subtle mx-1 hidden sm:block" />

          <button
            type="button"
            onClick={() => addTextAt(0.45, 0.45, '✓')}
            className="px-2 py-1.5 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink bg-surface-alt border border-border-subtle flex items-center gap-1"
            title="Drop a checkmark"
          >
            <Check className="w-3.5 h-3.5 text-accent" />
            Check
          </button>

          <button
            type="button"
            onClick={() => addTextAt(0.45, 0.5, new Date().toLocaleDateString())}
            className="px-2 py-1.5 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink bg-surface-alt border border-border-subtle flex items-center gap-1"
            title="Drop today's date"
          >
            <Calendar className="w-3.5 h-3.5 text-sky-accent" />
            Date
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="color"
            value={textColor}
            onChange={(e) => setTextColor(e.target.value)}
            title="Text / Ink color"
            className="w-7 h-7 rounded cursor-pointer border border-border-subtle bg-transparent"
          />
          <select
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            className="px-2 py-1.5 rounded-lg text-xs bg-surface-alt border border-border-subtle text-ink"
            title="Text size"
          >
            {[10, 12, 14, 16, 20, 24, 30].map((s) => (
              <option key={s} value={s}>
                {s}px
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
            disabled={annotations.length === 0}
            className="p-1.5 rounded-lg bg-surface-alt border border-border-subtle text-ink-muted hover:text-ink disabled:opacity-40"
            title="Undo last edit"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          {selectedId && (
            <button
              type="button"
              onClick={() => {
                setAnnotations((prev) => prev.filter((a) => a.id !== selectedId));
                setSelectedId(null);
              }}
              className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-accent hover:bg-red-500/20"
              title="Delete selected item"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="px-4 py-1.5 text-xs font-semibold text-on-accent bg-accent hover:bg-accent-hover rounded-lg shadow-xs flex items-center gap-1.5 disabled:opacity-50"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Saving {exportProgress}%
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                Save Edited PDF
              </>
            )}
          </button>
        </div>
      </div>

      {/* Sub-bar: Page Nav + Secure Redaction + Change File */}
      <div className="bg-surface-alt border border-border-subtle rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
            disabled={currentPage === 0}
            className="p-1 rounded bg-surface border border-border-subtle text-ink-muted hover:text-ink disabled:opacity-35"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono text-ink font-medium">
            Page {currentPage + 1} / {numPages}
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(numPages - 1, p + 1))}
            disabled={currentPage >= numPages - 1}
            className="p-1 rounded bg-surface border border-border-subtle text-ink-muted hover:text-ink disabled:opacity-35"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setDeletedPages((prev) => {
                const next = new Set(prev);
                if (next.has(currentPage)) next.delete(currentPage);
                else next.add(currentPage);
                return next;
              })
            }
            className={`ml-2 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
              deletedPages.has(currentPage)
                ? 'bg-red-500/15 border-red-500/40 text-red-accent'
                : 'bg-surface border-border-subtle text-ink-muted hover:text-ink'
            }`}
          >
            {deletedPages.has(currentPage) ? 'Page Marked for Deletion (Undo)' : 'Delete This Page'}
          </button>
        </div>

        <div className="flex items-center gap-4">
          <label className="flex items-center gap-1.5 text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={flattenWhiteouts}
              onChange={(e) => setFlattenWhiteouts(e.target.checked)}
              className="rounded accent-[var(--accent-emerald)]"
            />
            <ShieldCheck className="w-3.5 h-3.5 text-accent" />
            <span>True redaction (flatten erased pages)</span>
          </label>

          <button
            type="button"
            onClick={() => {
              setPdfFile(null);
              setPdfDoc(null);
              setExportedResult(null);
            }}
            className="text-ink-muted hover:text-ink underline"
          >
            Open another PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-accent">
          {error}
        </div>
      )}

      {exportedResult && (
        <div className="p-4 bg-surface border border-accent/40 rounded-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-accent shrink-0" />
            <div>
              <p className="text-sm font-semibold text-ink">{exportedResult.filename}</p>
              <p className="text-xs text-ink-muted">
                Ready ({formatBytes(exportedResult.blob.size)})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onSendToCompressor && (
              <button
                type="button"
                onClick={() =>
                  onSendToCompressor(
                    new File([exportedResult.blob], exportedResult.filename, {
                      type: 'application/pdf',
                    })
                  )
                }
                className="px-3.5 py-2 text-xs font-medium bg-elevated hover:bg-active border border-border-subtle rounded-lg text-ink flex items-center gap-1.5"
              >
                <Minimize2 className="w-3.5 h-3.5 text-accent" />
                Compress Edited PDF
              </button>
            )}
            <button
              type="button"
              onClick={() => downloadBlob(exportedResult.blob, exportedResult.filename)}
              className="px-4 py-2 text-xs font-semibold bg-accent hover:bg-accent-hover text-on-accent rounded-lg flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
          </div>
        </div>
      )}

      {/* Selected Text Quick-Edit Bar */}
      {selectedAnnotation?.type === 'text' && (
        <div className="bg-surface border border-border-subtle rounded-xl p-2.5 flex items-center gap-3 text-xs">
          <span className="text-ink-muted font-medium">Edit text:</span>
          <input
            type="text"
            value={selectedAnnotation.text}
            onChange={(e) =>
              setAnnotations((prev) =>
                prev.map((a) =>
                  a.id === selectedAnnotation.id && a.type === 'text'
                    ? { ...a, text: e.target.value }
                    : a
                )
              )
            }
            className="flex-1 px-2.5 py-1 bg-surface-alt border border-border-subtle rounded-lg text-ink focus:outline-none focus:border-accent"
          />
        </div>
      )}

      {/* Interactive PDF Page Workspace */}
      <div className="bg-surface-alt border border-border-subtle rounded-2xl p-4 sm:p-6 overflow-auto flex justify-center">
        <div className="relative inline-block shadow-lg border border-border-strong bg-white select-none">
          <canvas ref={pageCanvasRef} className="block max-w-full h-auto" />

          {deletedPages.has(currentPage) && (
            <div className="absolute inset-0 bg-red-950/50 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
              <span className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold shadow">
                THIS PAGE WILL BE DELETED ON EXPORT
              </span>
            </div>
          )}

          {/* SVG Layer for Strokes */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {pageAnnotations
              .filter((a): a is StrokeAnnotation => a.type === 'stroke')
              .map((s) => (
                <polyline
                  key={s.id}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={s.lineWidth * 0.16}
                  strokeOpacity={s.opacity}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={s.points.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                />
              ))}
            {draftStroke && draftStroke.length >= 2 && (
              <polyline
                fill="none"
                stroke={activeTool === 'highlight' ? '#facc15' : textColor}
                strokeWidth={activeTool === 'highlight' ? 2.2 : 0.35}
                strokeOpacity={activeTool === 'highlight' ? 0.38 : 1}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={draftStroke.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
              />
            )}
          </svg>

          {/* Interactive Annotation Overlay */}
          <div
            ref={overlayRef}
            onPointerDown={handleOverlayPointerDown}
            onPointerMove={handleOverlayPointerMove}
            onPointerUp={handleOverlayPointerUp}
            className={`absolute inset-0 ${
              activeTool === 'select' ? 'cursor-default' : 'cursor-crosshair'
            }`}
          >
            {/* Draft Whiteout/Redact Box */}
            {draftBox && (
              <div
                style={{
                  left: `${draftBox.x * 100}%`,
                  top: `${draftBox.y * 100}%`,
                  width: `${draftBox.w * 100}%`,
                  height: `${draftBox.h * 100}%`,
                  backgroundColor: activeTool === 'redact' ? '#111111' : '#ffffff',
                }}
                className="absolute border border-dashed border-accent pointer-events-none"
              />
            )}

            {/* Existing Boxes & Signatures & Text */}
            {pageAnnotations.map((a) => {
              const isSelected = a.id === selectedId;
              if (a.type === 'whiteout') {
                return (
                  <div
                    key={a.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(a.id);
                      const pt = getNormCoords(e.clientX, e.clientY);
                      moveStateRef.current = {
                        id: a.id,
                        mode: 'move',
                        startX: pt.x,
                        startY: pt.y,
                        origX: a.x,
                        origY: a.y,
                        origW: a.width,
                        origH: a.height,
                      };
                    }}
                    style={{
                      left: `${a.x * 100}%`,
                      top: `${a.y * 100}%`,
                      width: `${a.width * 100}%`,
                      height: `${a.height * 100}%`,
                      backgroundColor: a.color,
                    }}
                    className={`absolute cursor-move ${
                      isSelected ? 'ring-2 ring-accent' : 'ring-1 ring-black/15'
                    }`}
                  >
                    {isSelected && (
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          const pt = getNormCoords(e.clientX, e.clientY);
                          moveStateRef.current = {
                            id: a.id,
                            mode: 'resize',
                            startX: pt.x,
                            startY: pt.y,
                            origX: a.x,
                            origY: a.y,
                            origW: a.width,
                            origH: a.height,
                          };
                        }}
                        className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-accent rounded-full cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              }

              if (a.type === 'signature') {
                return (
                  <div
                    key={a.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(a.id);
                      const pt = getNormCoords(e.clientX, e.clientY);
                      moveStateRef.current = {
                        id: a.id,
                        mode: 'move',
                        startX: pt.x,
                        startY: pt.y,
                        origX: a.x,
                        origY: a.y,
                        origW: a.width,
                        origH: a.height,
                      };
                    }}
                    style={{
                      left: `${a.x * 100}%`,
                      top: `${a.y * 100}%`,
                      width: `${a.width * 100}%`,
                      height: `${a.height * 100}%`,
                    }}
                    className={`absolute cursor-move ${
                      isSelected ? 'ring-2 ring-accent bg-accent/5' : ''
                    }`}
                  >
                    <img
                      src={a.dataUrl}
                      alt="Signature"
                      className="w-full h-full object-contain pointer-events-none"
                    />
                    {isSelected && (
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          const pt = getNormCoords(e.clientX, e.clientY);
                          moveStateRef.current = {
                            id: a.id,
                            mode: 'resize',
                            startX: pt.x,
                            startY: pt.y,
                            origX: a.x,
                            origY: a.y,
                            origW: a.width,
                            origH: a.height,
                          };
                        }}
                        className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-accent rounded-full cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              }

              if (a.type === 'text') {
                return (
                  <div
                    key={a.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(a.id);
                      const pt = getNormCoords(e.clientX, e.clientY);
                      moveStateRef.current = {
                        id: a.id,
                        mode: 'move',
                        startX: pt.x,
                        startY: pt.y,
                        origX: a.x,
                        origY: a.y,
                        origW: 0,
                        origH: 0,
                      };
                    }}
                    style={{
                      left: `${a.x * 100}%`,
                      top: `${a.y * 100}%`,
                      color: a.color,
                      fontSize: `${a.fontSize * 1.15}px`,
                    }}
                    className={`absolute cursor-move px-1 whitespace-pre leading-tight font-sans ${
                      isSelected ? 'ring-1 ring-accent bg-white/70 rounded' : ''
                    }`}
                  >
                    {a.text}
                  </div>
                );
              }

              return null;
            })}
          </div>
        </div>
      </div>

      {/* Signature Modal */}
      {showSigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="bg-surface border border-border-subtle rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-border-subtle flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">Create Signature</h3>
              <button
                type="button"
                onClick={() => setShowSigModal(false)}
                className="p-1 text-ink-muted hover:text-ink rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1 bg-surface-alt p-1 rounded-lg border border-border-subtle text-xs">
                  {(['draw', 'type', 'upload'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setSigTab(tab)}
                      className={`px-3 py-1 rounded-md capitalize font-medium ${
                        sigTab === tab ? 'bg-active text-ink shadow-xs' : 'text-ink-muted'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  {['#111827', '#1d4ed8', '#dc2626'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSigColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-5 h-5 rounded-full ${
                        sigColor === c ? 'ring-2 ring-offset-2 ring-accent' : ''
                      }`}
                    />
                  ))}
                </div>
              </div>

              {sigTab === 'draw' && (
                <div>
                  <canvas
                    ref={sigCanvasRef}
                    width={460}
                    height={160}
                    onPointerDown={startSigDraw}
                    onPointerMove={moveSigDraw}
                    onPointerUp={endSigDraw}
                    onPointerLeave={endSigDraw}
                    className="w-full h-40 bg-white border border-border-strong rounded-xl cursor-crosshair touch-none"
                  />
                  <div className="flex justify-end mt-2">
                    <button
                      type="button"
                      onClick={clearSigPad}
                      className="text-xs text-ink-muted hover:text-ink underline"
                    >
                      Clear pad
                    </button>
                  </div>
                </div>
              )}

              {sigTab === 'type' && (
                <div className="space-y-3">
                  <input
                    type="text"
                    placeholder="Type your full name..."
                    value={typedSig}
                    onChange={(e) => setTypedSig(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-alt border border-border-subtle rounded-xl text-sm text-ink focus:outline-none focus:border-accent"
                  />
                  <div className="h-24 bg-white border border-border-strong rounded-xl flex items-center px-5">
                    <span
                      style={{ color: sigColor }}
                      className="font-editorial italic text-4xl truncate"
                    >
                      {typedSig || 'Signature preview'}
                    </span>
                  </div>
                </div>
              )}

              {sigTab === 'upload' && (
                <div className="py-6 text-center border border-dashed border-border-strong rounded-xl bg-surface-alt">
                  <input
                    ref={sigUploadRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleSigUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => sigUploadRef.current?.click()}
                    className="px-4 py-2 text-xs font-semibold bg-accent text-on-accent rounded-lg"
                  >
                    Upload Signature Image (PNG / JPG)
                  </button>
                </div>
              )}
            </div>

            {sigTab !== 'upload' && (
              <div className="px-5 py-3 border-t border-border-subtle bg-surface-alt flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSigModal(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveDrawnOrTypedSignature}
                  className="px-4 py-1.5 text-xs font-semibold bg-accent hover:bg-accent-hover text-on-accent rounded-lg"
                >
                  Place Signature
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
