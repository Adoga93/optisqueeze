import React, { useState, useRef, useEffect } from 'react';
import {
  FileText,
  UploadCloud,
  Plus,
  Download,
  Loader2,
  CheckCircle2,
  Trash2,
  RotateCw,
  Copy,
  ZoomIn,
  X,
  ArrowLeft,
  ArrowRight,
  Layers,
  LayoutGrid,
  FilePlus2,
  ArrowUpDown,
  Sparkles,
  GripVertical,
  Minimize2,
  Eye,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  LoadedPdfSource,
  MergePageItem,
  MergePdfResult,
  loadPdfForMerge,
  createBlankMergePage,
  mergePdfPages,
  createSecondSamplePdf,
} from '../lib/converters/pdfMerger';
import { convertImagesToPdf } from '../lib/converters/imageConverter';
import { createSamplePdf } from '../lib/sampleFiles';
import { formatBytes, downloadBlob } from '../lib/utils';

interface PdfMergerStudioProps {
  onSendToCompressor?: (file: File) => void;
}

const DOC_ACCENT_BARS = [
  'bg-emerald-500',
  'bg-sky-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-violet-500',
  'bg-cyan-500',
];

const DOC_TEXT_COLORS = [
  'text-emerald-400',
  'text-sky-400',
  'text-amber-400',
  'text-rose-400',
  'text-violet-400',
  'text-cyan-400',
];

export const PdfMergerStudio: React.FC<PdfMergerStudioProps> = ({ onSendToCompressor }) => {
  const [viewMode, setViewMode] = useState<'files' | 'pages'>('files');
  const [sources, setSources] = useState<Record<string, LoadedPdfSource>>({});
  const [fileOrder, setFileOrder] = useState<string[]>([]);
  const [pages, setPages] = useState<MergePageItem[]>([]);

  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('');
  const [isMerging, setIsMerging] = useState(false);
  const [mergeProgress, setMergeProgress] = useState(0);
  const [result, setResult] = useState<MergePdfResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Output options
  const [outputFilename, setOutputFilename] = useState('Merged_Document.pdf');
  const [optimizeStreams, setOptimizeStreams] = useState(true);
  const [stripMetadata, setStripMetadata] = useState(true);

  // Drag-and-drop state
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isDropzoneActive, setIsDropzoneActive] = useState(false);

  // Lightbox preview & positional insertion states
  const [zoomPage, setZoomPage] = useState<MergePageItem | null>(null);
  const [showMergedPreview, setShowMergedPreview] = useState(false);
  const [openInsertMenuUid, setOpenInsertMenuUid] = useState<string | null>(null);
  const [externalDropPageIdx, setExternalDropPageIdx] = useState<number | null>(null);
  const [recentlyInsertedUids, setRecentlyInsertedUids] = useState<Set<string>>(new Set());
  const [insertNotice, setInsertNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingInsertIndexRef = useRef<number | undefined>(undefined);
  const colorCounterRef = useRef(0);

  // Clean up object URLs on unmount or result replacement
  useEffect(() => {
    return () => {
      if (result?.previewUrl) {
        URL.revokeObjectURL(result.previewUrl);
      }
    };
  }, [result]);

  // Close per-page insert popover when clicking outside
  useEffect(() => {
    if (!openInsertMenuUid) return;
    const handleOutsideClick = () => setOpenInsertMenuUid(null);
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, [openInsertMenuUid]);

  const triggerFilePickerAt = (insertAtPageIndex?: number) => {
    pendingInsertIndexRef.current = insertAtPageIndex;
    setOpenInsertMenuUid(null);
    fileInputRef.current?.click();
  };

  const addPdfFiles = async (incomingFiles: File[], insertAtPageIndex?: number) => {
    const supportedFiles = incomingFiles.filter((f) => {
      const lower = f.name.toLowerCase();
      return (
        f.type === 'application/pdf' ||
        lower.endsWith('.pdf') ||
        f.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|bmp)$/.test(lower)
      );
    });

    if (supportedFiles.length === 0) {
      setError('Please select valid PDF (.pdf) or image (.png, .jpg, .webp) files to insert.');
      return;
    }

    setError(null);
    setResult(null);
    setIsLoadingFiles(true);

    try {
      const addedSources: Record<string, LoadedPdfSource> = {};
      const addedFileIds: string[] = [];
      const addedPages: MergePageItem[] = [];

      for (let i = 0; i < supportedFiles.length; i++) {
        let file = supportedFiles[i];
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

        if (!isPdf) {
          setLoadingLabel(`Converting image ${file.name} to PDF page (${i + 1}/${supportedFiles.length})...`);
          const converted = await convertImagesToPdf([file], {
            pageSize: 'fit_image',
            orientation: 'auto',
            margin: 0,
          });
          if (!converted.blob) continue;
          file = new File([converted.blob], converted.filename, { type: 'application/pdf' });
        }

        setLoadingLabel(`Rendering thumbnails for ${file.name} (${i + 1}/${supportedFiles.length})...`);
        const docId = `pdf_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
        const colorIndex = colorCounterRef.current % DOC_ACCENT_BARS.length;
        colorCounterRef.current += 1;

        const { source, pages: docPages } = await loadPdfForMerge(file, docId, colorIndex);
        addedSources[docId] = source;
        addedFileIds.push(docId);
        addedPages.push(...docPages);
      }

      setSources((prev) => ({ ...prev, ...addedSources }));
      setFileOrder((prev) => [...prev, ...addedFileIds]);
      setPages((prev) => {
        if (
          insertAtPageIndex !== undefined &&
          insertAtPageIndex >= 0 &&
          insertAtPageIndex <= prev.length
        ) {
          const next = [...prev];
          next.splice(insertAtPageIndex, 0, ...addedPages);
          return next;
        }
        return [...prev, ...addedPages];
      });

      // Highlight newly inserted pages briefly and show a clear positional notice
      if (insertAtPageIndex !== undefined && addedPages.length > 0) {
        const newUidSet = new Set(addedPages.map((p) => p.uid));
        setRecentlyInsertedUids(newUidSet);
        const posLabel =
          insertAtPageIndex === 0
            ? 'before Page 1'
            : `after Page ${insertAtPageIndex}`;
        setInsertNotice(
          `Inserted ${addedPages.length} page${addedPages.length === 1 ? '' : 's'} from ${
            supportedFiles.length === 1 ? supportedFiles[0].name : `${supportedFiles.length} documents`
          } ${posLabel}.`
        );
        setTimeout(() => {
          setRecentlyInsertedUids(new Set());
        }, 2800);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Could not read document: ${msg}`);
    } finally {
      setIsLoadingFiles(false);
      setLoadingLabel('');
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const insertIdx = pendingInsertIndexRef.current;
    pendingInsertIndexRef.current = undefined;
    if (e.target.files && e.target.files.length > 0) {
      addPdfFiles(Array.from(e.target.files), insertIdx);
      e.target.value = '';
    }
  };

  const handleDropFiles = (e: React.DragEvent, insertAtPageIndex?: number) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropzoneActive(false);
    setExternalDropPageIdx(null);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addPdfFiles(Array.from(e.dataTransfer.files), insertAtPageIndex);
    }
  };

  const handleLoadSamples = async () => {
    setError(null);
    const [pdf1, pdf2] = await Promise.all([createSamplePdf(), createSecondSamplePdf()]);
    await addPdfFiles([pdf1, pdf2]);
  };

  // --- File-level operations (Files View) ---
  const moveFile = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= fileOrder.length || fromIdx === toIdx) return;

    const updatedOrder = [...fileOrder];
    const [movedDocId] = updatedOrder.splice(fromIdx, 1);
    updatedOrder.splice(toIdx, 0, movedDocId);
    setFileOrder(updatedOrder);

    // Reorder the underlying pages array to match the new file order
    setPages((prevPages) => {
      const byDoc = new Map<string, MergePageItem[]>();
      const blanks: MergePageItem[] = [];
      for (const p of prevPages) {
        if (p.isBlankPage) {
          blanks.push(p);
        } else {
          const list = byDoc.get(p.docId) || [];
          list.push(p);
          byDoc.set(p.docId, list);
        }
      }
      const reordered: MergePageItem[] = [];
      for (const id of updatedOrder) {
        const list = byDoc.get(id);
        if (list) reordered.push(...list);
      }
      reordered.push(...blanks);
      return reordered;
    });
    setResult(null);
  };

  const removeFile = (docId: string) => {
    setFileOrder((prev) => prev.filter((id) => id !== docId));
    setPages((prev) => prev.filter((p) => p.docId !== docId));
    setSources((prev) => {
      const copy = { ...prev };
      delete copy[docId];
      return copy;
    });
    setResult(null);
  };

  const duplicateFile = (docId: string) => {
    const src = sources[docId];
    if (!src) return;
    const existingPages = pages.filter((p) => p.docId === docId);
    const clonedPages = existingPages.map((p) => ({
      ...p,
      uid: `${docId}_dup_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    }));
    setPages((prev) => [...prev, ...clonedPages]);
    setResult(null);
  };

  // --- Page-level operations (Pages View) ---
  const movePage = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= pages.length || fromIdx === toIdx) return;
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setResult(null);
  };

  const rotatePage = (uid: string) => {
    setPages((prev) =>
      prev.map((p) => (p.uid === uid ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
    setResult(null);
  };

  const duplicatePage = (idx: number) => {
    setPages((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const clone: MergePageItem = {
        ...target,
        uid: `${target.docId}_copy_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
    setResult(null);
  };

  const removePage = (uid: string) => {
    setPages((prev) => {
      const next = prev.filter((p) => p.uid !== uid);
      // Clean up fileOrder if all pages of a document were removed
      const remainingDocIds = new Set(next.map((p) => p.docId));
      setFileOrder((order) => order.filter((id) => remainingDocIds.has(id)));
      return next;
    });
    setResult(null);
  };

  const handleInsertBlankPage = (insertAtIndex?: number) => {
    const blank = createBlankMergePage();
    setPages((prev) => {
      if (insertAtIndex !== undefined && insertAtIndex >= 0 && insertAtIndex <= prev.length) {
        const next = [...prev];
        next.splice(insertAtIndex, 0, blank);
        return next;
      }
      return [...prev, blank];
    });
    setOpenInsertMenuUid(null);
    setViewMode('pages');
    setResult(null);
  };

  const handleReverseOrder = () => {
    if (viewMode === 'files') {
      const reversed = [...fileOrder].reverse();
      setFileOrder(reversed);
      setPages((prev) => {
        const byDoc = new Map<string, MergePageItem[]>();
        prev.forEach((p) => {
          const list = byDoc.get(p.docId) || [];
          list.push(p);
          byDoc.set(p.docId, list);
        });
        const out: MergePageItem[] = [];
        reversed.forEach((id) => {
          const list = byDoc.get(id);
          if (list) out.push(...list);
        });
        return out;
      });
    } else {
      setPages((prev) => [...prev].reverse());
    }
    setResult(null);
  };

  const handleSortFilesAZ = () => {
    const sorted = [...fileOrder].sort((a, b) =>
      (sources[a]?.name || '').localeCompare(sources[b]?.name || '')
    );
    setFileOrder(sorted);
    setPages((prev) => {
      const byDoc = new Map<string, MergePageItem[]>();
      prev.forEach((p) => {
        const list = byDoc.get(p.docId) || [];
        list.push(p);
        byDoc.set(p.docId, list);
      });
      const out: MergePageItem[] = [];
      sorted.forEach((id) => {
        const list = byDoc.get(id);
        if (list) out.push(...list);
      });
      return out;
    });
    setResult(null);
  };

  const handleClearAll = () => {
    setSources({});
    setFileOrder([]);
    setPages([]);
    setResult(null);
    setError(null);
  };

  // --- Merge Execution ---
  const handleMerge = async () => {
    if (pages.length === 0) return;
    setIsMerging(true);
    setMergeProgress(5);
    setError(null);

    try {
      const merged = await mergePdfPages(
        sources,
        pages,
        {
          outputFilename,
          optimizeStreams,
          stripMetadata,
        },
        setMergeProgress
      );

      setResult(merged);
      confetti({
        particleCount: 65,
        spread: 75,
        origin: { y: 0.75 },
        colors: ['#34d399', '#38bdf8', '#f59e0b'],
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Merge failed: ${msg}`);
    } finally {
      setIsMerging(false);
    }
  };

  // Drag handlers for both Files View and Pages View
  const onDragStartItem = (idx: number) => {
    setDragIndex(idx);
  };

  const onDragOverItem = (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    if (dragOverIndex !== idx) {
      setDragOverIndex(idx);
    }
  };

  const onDropItem = (e: React.DragEvent, targetIdx: number) => {
    e.preventDefault();
    if (dragIndex !== null && dragIndex !== targetIdx) {
      if (viewMode === 'files') {
        moveFile(dragIndex, targetIdx);
      } else {
        movePage(dragIndex, targetIdx);
      }
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const onDragEndItem = () => {
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const totalInputBytes = fileOrder.reduce((acc, id) => acc + (sources[id]?.size || 0), 0);

  return (
    <div className="w-full space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf,.png,.jpg,.jpeg,.webp"
        className="hidden"
        onChange={handleFileInput}
      />

      {/* Adobe-Style Header & Action Toolbar */}
      <div className="bg-neutral-900/60 border border-neutral-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-4 border-b border-neutral-800/80">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">
              Combine &amp; Organize PDFs
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Drag to reorder documents or expand all pages to interleave, rotate, and delete individual pages — lossless vector quality.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle: Files vs Expanded Pages */}
            <div className="flex items-center p-1 bg-neutral-950 rounded-lg border border-neutral-800 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('files')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  viewMode === 'files'
                    ? 'bg-neutral-800 text-white shadow-sm'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                Files ({fileOrder.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pages')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  viewMode === 'pages'
                    ? 'bg-neutral-800 text-white shadow-sm'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 text-sky-400" />
                Expand All Pages ({pages.length})
              </button>
            </div>

            <button
              type="button"
              disabled={isLoadingFiles || isMerging}
              onClick={() => triggerFilePickerAt(undefined)}
              className="px-3.5 py-2 text-xs font-semibold text-neutral-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Add PDF Files
            </button>
          </div>
        </div>

        {/* Secondary Organizer Controls & Output Filename */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {pages.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => handleInsertBlankPage()}
                  className="px-2.5 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-neutral-400" />
                  Insert Blank Page
                </button>
                <button
                  type="button"
                  onClick={handleSortFilesAZ}
                  className="px-2.5 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-neutral-400" />
                  Sort A–Z
                </button>
                <button
                  type="button"
                  onClick={handleReverseOrder}
                  className="px-2.5 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 transition-colors whitespace-nowrap"
                >
                  Reverse Order
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-2.5 py-1.5 rounded-lg bg-neutral-950 hover:bg-rose-500/10 border border-neutral-800 hover:border-rose-500/30 text-neutral-400 hover:text-rose-400 transition-colors flex items-center gap-1 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear All
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isLoadingFiles}
                onClick={handleLoadSamples}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700/60 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Load 2 Sample PDFs to Test
              </button>
            )}
          </div>

          {/* Output Name + Optimize toggle */}
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="flex items-center gap-2 flex-1 md:flex-initial">
              <label htmlFor="merged-filename" className="text-neutral-400 whitespace-nowrap">
                Output Name:
              </label>
              <input
                id="merged-filename"
                type="text"
                value={outputFilename}
                onChange={(e) => setOutputFilename(e.target.value)}
                className="w-48 px-2.5 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-white focus:border-emerald-500 focus:outline-none"
                placeholder="Merged_Document.pdf"
              />
            </div>

            <label className="flex items-center gap-1.5 text-neutral-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={optimizeStreams}
                onChange={(e) => {
                  setOptimizeStreams(e.target.checked);
                  setStripMetadata(e.target.checked);
                }}
                className="rounded accent-emerald-500"
              />
              <span>Compact &amp; Optimize Size</span>
            </label>
          </div>
        </div>
      </div>

      {/* Loading Indicator */}
      {isLoadingFiles && (
        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center gap-3 text-xs text-neutral-300">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-400 shrink-0" />
          <span>{loadingLabel || 'Reading PDF pages...'}</span>
        </div>
      )}

      {/* Error Notice */}
      {error && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-rose-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Positional Insert Confirmation Notice */}
      {insertNotice && (
        <div className="px-4 py-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            {insertNotice}
          </span>
          <button onClick={() => setInsertNotice(null)} className="text-emerald-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Empty State Dropzone OR Visual Organizer Grid */}
      {pages.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDropzoneActive(true);
          }}
          onDragLeave={() => setIsDropzoneActive(false)}
          onDrop={handleDropFiles}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl p-10 sm:p-14 text-center cursor-pointer transition-all duration-200 group ${
            isDropzoneActive
              ? 'border-emerald-400 bg-emerald-500/5 scale-[1.005]'
              : 'border-neutral-800 bg-neutral-900/40 hover:border-neutral-700 hover:bg-neutral-900/70'
          }`}
        >
          <div className="max-w-lg mx-auto flex flex-col items-center">
            <div className="w-14 h-14 rounded-xl bg-neutral-800/80 border border-neutral-700/60 flex items-center justify-center text-neutral-300 group-hover:text-emerald-400 group-hover:border-emerald-500/40 group-hover:scale-105 transition-all mb-4">
              <UploadCloud className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              Drop multiple PDFs here to combine
            </h3>
            <p className="text-xs sm:text-sm text-neutral-400 mb-6 leading-relaxed">
              Just like Adobe Acrobat: preview every page thumbnail, drag to reorder entire documents or individual pages, rotate sideways scans, remove unwanted pages, and combine into one crisp PDF.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                className="px-5 py-2.5 text-xs font-semibold text-neutral-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg shadow-sm transition-colors"
              >
                Select PDF Files
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleLoadSamples();
                }}
                className="px-4 py-2.5 text-xs font-medium text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700/60 rounded-lg transition-colors flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Try With 2 Sample PDFs
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) {
              e.preventDefault();
              setIsDropzoneActive(true);
            }
          }}
          onDragLeave={() => setIsDropzoneActive(false)}
          onDrop={(e) => {
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              handleDropFiles(e);
            }
          }}
          className={`rounded-xl border p-4 sm:p-5 transition-colors ${
            isDropzoneActive
              ? 'border-emerald-400 bg-emerald-500/5'
              : 'border-neutral-800 bg-neutral-950/60'
          }`}
        >
          {/* Context Metadata Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-neutral-800/80 text-xs text-neutral-400">
            <div className="flex items-center gap-2">
              <span className="font-medium text-neutral-200">
                {viewMode === 'files'
                  ? 'Document Order — Drag cards to rearrange PDFs or click Expand Pages'
                  : 'Page Organizer — Drag pages, or click + on any page to insert a new document right there'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {fileOrder.length} file{fileOrder.length === 1 ? '' : 's'} · {pages.length} page
                {pages.length === 1 ? '' : 's'} · {formatBytes(totalInputBytes)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleMerge}
              disabled={isMerging || pages.length === 0}
              className="px-4 py-2 text-xs font-semibold text-neutral-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50 whitespace-nowrap"
            >
              {isMerging ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Merging ({mergeProgress}%)...
                </>
              ) : (
                <>
                  <Layers className="w-3.5 h-3.5" />
                  Combine {pages.length} Page{pages.length === 1 ? '' : 's'} into PDF
                </>
              )}
            </button>
          </div>

          {/* VIEW 1: FILES VIEW */}
          {viewMode === 'files' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {fileOrder.map((docId, idx) => {
                const src = sources[docId];
                if (!src) return null;
                const activeDocPages = pages.filter((p) => p.docId === docId);
                const barColor = DOC_ACCENT_BARS[src.colorIndex % DOC_ACCENT_BARS.length];
                const isOver = dragOverIndex === idx && dragIndex !== idx;

                return (
                  <div
                    key={docId}
                    draggable
                    onDragStart={() => onDragStartItem(idx)}
                    onDragOver={(e) => onDragOverItem(e, idx)}
                    onDrop={(e) => onDropItem(e, idx)}
                    onDragEnd={onDragEndItem}
                    className={`rounded-xl border bg-neutral-900/70 overflow-hidden flex flex-col justify-between transition-all cursor-grab active:cursor-grabbing ${
                      isOver
                        ? 'border-emerald-400 ring-2 ring-emerald-400/30 scale-[1.01]'
                        : dragIndex === idx
                        ? 'opacity-50 border-neutral-700'
                        : 'border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                    <div className={`h-1 w-full ${barColor}`} />

                    {/* Top Card Header */}
                    <div className="px-3 py-2 flex items-center justify-between text-[11px] text-neutral-400 border-b border-neutral-800/80">
                      <span className="flex items-center gap-1 font-mono tabular-nums text-neutral-300">
                        <GripVertical className="w-3.5 h-3.5 text-neutral-600" />
                        #{idx + 1}
                      </span>
                      <span className="font-mono tabular-nums">
                        {activeDocPages.length} pg · {formatBytes(src.size)}
                      </span>
                    </div>

                    {/* Stacked Document Cover Thumbnail */}
                    <div className="p-4 flex items-center justify-center bg-neutral-950/60 min-h-[190px] relative group">
                      <div className="relative">
                        {activeDocPages.length > 1 && (
                          <div className="absolute -right-1.5 -bottom-1.5 w-full h-full rounded border border-neutral-700 bg-neutral-800/80" />
                        )}
                        {src.coverThumbnail ? (
                          <img
                            src={src.coverThumbnail}
                            alt={src.name}
                            className="relative max-h-[170px] w-auto object-contain rounded border border-neutral-700 shadow-md bg-white"
                          />
                        ) : (
                          <div className="w-28 h-36 rounded bg-neutral-900 border border-neutral-800 flex items-center justify-center">
                            <FileText className="w-8 h-8 text-neutral-600" />
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setViewMode('pages')}
                        className="absolute bottom-2 right-2 px-2.5 py-1 text-[11px] font-medium bg-neutral-900/95 hover:bg-neutral-800 text-neutral-100 border border-neutral-700 rounded shadow-sm transition-colors"
                      >
                        Expand Pages
                      </button>
                    </div>

                    {/* Filename & Controls */}
                    <div className="p-3 border-t border-neutral-800/80 space-y-2.5">
                      <p className="text-xs font-medium text-neutral-200 truncate" title={src.name}>
                        {src.name}
                      </p>

                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveFile(idx, idx - 1)}
                            title="Move left"
                            className="p-1.5 rounded bg-neutral-950 hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 transition-colors"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === fileOrder.length - 1}
                            onClick={() => moveFile(idx, idx + 1)}
                            title="Move right"
                            className="p-1.5 rounded bg-neutral-950 hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 transition-colors"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => duplicateFile(docId)}
                            title="Duplicate document pages"
                            className="p-1.5 rounded bg-neutral-950 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFile(docId)}
                            title="Remove document"
                            className="p-1.5 rounded bg-neutral-950 hover:bg-rose-500/15 text-neutral-400 hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Add More Card */}
              <button
                type="button"
                onClick={() => triggerFilePickerAt(undefined)}
                className="min-h-[260px] rounded-xl border-2 border-dashed border-neutral-800 hover:border-emerald-500/50 bg-neutral-900/20 hover:bg-emerald-500/5 flex flex-col items-center justify-center gap-2 text-neutral-400 hover:text-emerald-400 transition-all"
              >
                <Plus className="w-6 h-6" />
                <span className="text-xs font-semibold">Add Another PDF</span>
              </button>
            </div>
          )}

          {/* VIEW 2: EXPANDED PAGES VIEW (Adobe Acrobat Organize Pages + Insert-at-Any-Page Style) */}
          {viewMode === 'pages' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5">
              {pages.map((page, idx) => {
                const barColor =
                  page.docColorIndex >= 0
                    ? DOC_ACCENT_BARS[page.docColorIndex % DOC_ACCENT_BARS.length]
                    : 'bg-neutral-600';
                const textColor =
                  page.docColorIndex >= 0
                    ? DOC_TEXT_COLORS[page.docColorIndex % DOC_TEXT_COLORS.length]
                    : 'text-neutral-400';
                const isOver = dragOverIndex === idx && dragIndex !== idx;
                const isExternalDropTarget = externalDropPageIdx === idx;
                const isNewlyInserted = recentlyInsertedUids.has(page.uid);
                const isInsertMenuOpen = openInsertMenuUid === page.uid;

                return (
                  <div
                    key={page.uid}
                    draggable
                    onDragStart={() => onDragStartItem(idx)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (e.dataTransfer.types.includes('Files')) {
                        e.stopPropagation();
                        setExternalDropPageIdx(idx);
                      } else {
                        onDragOverItem(e, idx);
                      }
                    }}
                    onDragLeave={() => {
                      if (externalDropPageIdx === idx) setExternalDropPageIdx(null);
                    }}
                    onDrop={(e) => {
                      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                        handleDropFiles(e, idx + 1);
                      } else {
                        onDropItem(e, idx);
                      }
                    }}
                    onDragEnd={onDragEndItem}
                    className={`relative rounded-xl border bg-neutral-900/70 flex flex-col justify-between transition-all cursor-grab active:cursor-grabbing group ${
                      isExternalDropTarget
                        ? 'border-sky-400 ring-2 ring-sky-400/40 scale-[1.02]'
                        : isOver
                        ? 'border-emerald-400 ring-2 ring-emerald-400/30 scale-[1.02]'
                        : isNewlyInserted
                        ? 'border-emerald-400 ring-2 ring-emerald-500/30'
                        : dragIndex === idx
                        ? 'opacity-45 border-neutral-700'
                        : 'border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                    <div className={`h-1 w-full rounded-t-xl ${barColor}`} />

                    {/* Page Number & Source Indicator */}
                    <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] border-b border-neutral-800/70 bg-neutral-950/40">
                      <span className="font-mono font-semibold tabular-nums text-white">
                        Page {idx + 1}
                      </span>
                      <span className={`font-mono text-[10px] ${textColor}`}>
                        {page.isBlankPage ? 'Blank' : `p.${page.sourcePageIndex + 1}`}
                      </span>
                    </div>

                    {/* Page Thumbnail with Rotation & Hover Actions */}
                    <div
                      onClick={() => setZoomPage(page)}
                      className="p-3 bg-neutral-950/60 flex items-center justify-center min-h-[160px] relative cursor-zoom-in overflow-hidden"
                    >
                      <img
                        src={page.thumbnailUrl}
                        alt={`${page.docName} page ${page.sourcePageIndex + 1}`}
                        style={{ transform: `rotate(${page.rotation}deg)` }}
                        className="max-h-[140px] max-w-full object-contain rounded shadow bg-white transition-transform duration-150"
                      />

                      {/* Desktop Drop Overlay Hint */}
                      {isExternalDropTarget && (
                        <div className="absolute inset-0 bg-sky-950/85 backdrop-blur-[1px] flex flex-col items-center justify-center p-2 text-center">
                          <Plus className="w-5 h-5 text-sky-400 mb-1" />
                          <span className="text-[11px] font-semibold text-white">
                            Insert after Page {idx + 1}
                          </span>
                        </div>
                      )}

                      {/* Quick Action Overlay */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <button
                          type="button"
                          onClick={() => setZoomPage(page)}
                          title="Zoom preview"
                          className="p-1 rounded bg-neutral-900/90 hover:bg-neutral-800 text-neutral-200 border border-neutral-700"
                        >
                          <ZoomIn className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Footer Source Caption + Actions */}
                    <div className="p-2 border-t border-neutral-800/80 space-y-1.5 relative">
                      <p
                        className="text-[11px] text-neutral-400 truncate"
                        title={page.docName}
                      >
                        {page.docName}
                      </p>

                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => movePage(idx, idx - 1)}
                            title="Move earlier"
                            className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-25"
                          >
                            <ArrowLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === pages.length - 1}
                            onClick={() => movePage(idx, idx + 1)}
                            title="Move later"
                            className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-25"
                          >
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-0.5">
                          {/* Insert Document at this Page Trigger */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenInsertMenuUid(isInsertMenuOpen ? null : page.uid);
                            }}
                            title={`Insert new PDF before or after Page ${idx + 1}`}
                            className={`p-1 rounded transition-colors ${
                              isInsertMenuOpen
                                ? 'bg-emerald-500 text-neutral-950'
                                : 'hover:bg-emerald-500/15 text-emerald-400 hover:text-emerald-300'
                            }`}
                          >
                            <FilePlus2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => rotatePage(page.uid)}
                            title="Rotate 90° clockwise"
                            className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-emerald-400"
                          >
                            <RotateCw className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicatePage(idx)}
                            title="Duplicate page"
                            className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removePage(page.uid)}
                            title="Delete page"
                            className="p-1 rounded hover:bg-rose-500/15 text-neutral-400 hover:text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* Positional Insert Popover Menu */}
                      {isInsertMenuOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute bottom-full right-1 mb-1.5 z-30 w-48 bg-neutral-900 border border-neutral-700 rounded-lg shadow-2xl py-1 text-xs"
                        >
                          <div className="px-2.5 py-1 text-[10px] font-semibold text-neutral-400 border-b border-neutral-800">
                            Insert at Page {idx + 1}
                          </div>
                          <button
                            type="button"
                            onClick={() => triggerFilePickerAt(idx)}
                            className="w-full px-2.5 py-1.5 text-left text-neutral-200 hover:bg-neutral-800 hover:text-emerald-400 flex items-center gap-2 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>Insert PDF before Page {idx + 1}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerFilePickerAt(idx + 1)}
                            className="w-full px-2.5 py-1.5 text-left text-neutral-200 hover:bg-neutral-800 hover:text-emerald-400 flex items-center gap-2 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>Insert PDF after Page {idx + 1}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInsertBlankPage(idx + 1)}
                            className="w-full px-2.5 py-1.5 text-left text-neutral-300 hover:bg-neutral-800 hover:text-white flex items-center gap-2 border-t border-neutral-800 mt-0.5 pt-1.5 transition-colors"
                          >
                            <FilePlus2 className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                            <span>Blank page after Page {idx + 1}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Add More Card */}
              <button
                type="button"
                onClick={() => triggerFilePickerAt(undefined)}
                className="min-h-[220px] rounded-xl border-2 border-dashed border-neutral-800 hover:border-emerald-500/50 bg-neutral-900/20 hover:bg-emerald-500/5 flex flex-col items-center justify-center gap-2 text-neutral-400 hover:text-emerald-400 transition-all"
              >
                <Plus className="w-5 h-5" />
                <span className="text-xs font-medium">Add PDF</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Merged Result Banner */}
      {result && (
        <div className="p-5 bg-neutral-900/80 border border-emerald-500/40 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">{result.filename}</h3>
              <p className="text-xs text-neutral-400 mt-0.5 font-mono tabular-nums">
                {result.totalPages} pages combined from {result.sourceDocCount} PDF
                {result.sourceDocCount === 1 ? '' : 's'} · {formatBytes(result.sizeBytes)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMergedPreview(true)}
              className="px-3.5 py-2 text-xs font-medium text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700/60 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5 text-sky-400" />
              Preview PDF
            </button>

            {onSendToCompressor && (
              <button
                type="button"
                onClick={() => {
                  const mergedFile = new File([result.blob], result.filename, {
                    type: 'application/pdf',
                  });
                  onSendToCompressor(mergedFile);
                }}
                className="px-3.5 py-2 text-xs font-medium text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700/60 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Minimize2 className="w-3.5 h-3.5 text-emerald-400" />
                Send to Compressor
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadBlob(result.blob, result.filename)}
              className="px-4 py-2 text-xs font-semibold text-neutral-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Download Merged PDF
            </button>
          </div>
        </div>
      )}

      {/* Individual Page Zoom Modal */}
      {zoomPage && (() => {
        const zoomIdx = pages.findIndex((p) => p.uid === zoomPage.uid);
        return (
          <div
            onClick={() => setZoomPage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
            >
              <div className="px-5 py-3.5 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white truncate">
                  {zoomIdx >= 0 ? `Page ${zoomIdx + 1} · ` : ''}
                  {zoomPage.docName} —{' '}
                  {zoomPage.isBlankPage ? 'Blank Page' : `Original Page ${zoomPage.sourcePageIndex + 1}`}
                </span>
                <div className="flex items-center gap-1.5">
                  {zoomIdx >= 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setZoomPage(null);
                          triggerFilePickerAt(zoomIdx);
                        }}
                        className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 flex items-center gap-1 whitespace-nowrap"
                      >
                        <FilePlus2 className="w-3.5 h-3.5 text-emerald-400" />
                        Insert Before
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setZoomPage(null);
                          triggerFilePickerAt(zoomIdx + 1);
                        }}
                        className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 flex items-center gap-1 whitespace-nowrap"
                      >
                        <FilePlus2 className="w-3.5 h-3.5 text-emerald-400" />
                        Insert After
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      rotatePage(zoomPage.uid);
                      setZoomPage((prev) =>
                        prev ? { ...prev, rotation: (prev.rotation + 90) % 360 } : null
                      );
                    }}
                    className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 flex items-center gap-1 whitespace-nowrap"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-emerald-400" />
                    Rotate 90°
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomPage(null)}
                    className="p-1 text-neutral-400 hover:text-white rounded"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-6 bg-neutral-950 flex items-center justify-center max-h-[75vh] overflow-auto">
                <img
                  src={zoomPage.thumbnailUrl}
                  alt="Zoomed page preview"
                  style={{ transform: `rotate(${zoomPage.rotation}deg)` }}
                  className="max-h-[65vh] w-auto object-contain rounded shadow-lg bg-white transition-transform"
                />
              </div>
            </div>
          </div>
        );
      })()}

      {/* Full Merged PDF Live Preview Modal */}
      {showMergedPreview && result && (
        <div
          onClick={() => setShowMergedPreview(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-5xl w-full h-[86vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">{result.filename}</h3>
                <span className="text-xs text-neutral-400 font-mono tabular-nums">
                  {result.totalPages} pages · {formatBytes(result.sizeBytes)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadBlob(result.blob, result.filename)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-neutral-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setShowMergedPreview(false)}
                  className="p-1.5 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <iframe
              src={result.previewUrl}
              title="Merged PDF Preview"
              className="flex-1 w-full bg-neutral-950"
            />
          </div>
        </div>
      )}
    </div>
  );
};
