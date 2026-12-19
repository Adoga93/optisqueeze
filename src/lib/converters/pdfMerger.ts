import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { PDFDocument, PDFName, degrees, rgb, StandardFonts } from 'pdf-lib';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const CMAP_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/cmaps/';
const STANDARD_FONT_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/standard_fonts/';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/wasm/';

export interface MergePageItem {
  uid: string;
  docId: string;
  docName: string;
  docColorIndex: number;
  sourcePageIndex: number; // 0-based index in source PDF (-1 for blank page)
  rotation: number; // 0 | 90 | 180 | 270
  thumbnailUrl: string;
  width: number;
  height: number;
  isBlankPage?: boolean;
}

export interface LoadedPdfSource {
  id: string;
  file: File;
  name: string;
  size: number;
  pageCount: number;
  colorIndex: number;
  coverThumbnail: string;
  bytes: ArrayBuffer;
}

export interface MergePdfOptions {
  outputFilename: string;
  optimizeStreams: boolean;
  stripMetadata: boolean;
}

export interface MergePdfResult {
  blob: Blob;
  filename: string;
  totalPages: number;
  sourceDocCount: number;
  sizeBytes: number;
  previewUrl: string;
}

/**
 * Loads a PDF file, extracts its raw bytes, and renders thumbnails for every page
 * so users can visually organize, reorder, rotate, and delete pages just like Adobe Acrobat.
 */
export async function loadPdfForMerge(
  file: File,
  docId: string,
  colorIndex: number,
  onProgress?: (percent: number) => void
): Promise<{ source: LoadedPdfSource; pages: MergePageItem[] }> {
  const bytes = await file.arrayBuffer();
  // Clone buffer for pdfjs because pdfjs may transfer/detach the typed array buffer
  const pdfJsCopy = bytes.slice(0);

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(pdfJsCopy),
    cMapUrl: CMAP_URL,
    cMapPacked: true,
    standardFontDataUrl: STANDARD_FONT_URL,
    wasmUrl: WASM_URL,
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;
  const pages: MergePageItem[] = [];

  try {
    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const unscaledViewport = page.getViewport({ scale: 1 });
      // Target ~320px height for crisp, fast thumbnails without consuming excessive RAM
      const scale = Math.min(0.65, 320 / Math.max(unscaledViewport.width, unscaledViewport.height));
      const viewport = page.getViewport({ scale: Math.max(0.25, scale) });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d', { alpha: false });

      let thumbnailUrl = '';
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: ctx,
          viewport,
          canvas,
        } as unknown as Parameters<typeof page.render>[0]).promise;

        thumbnailUrl = canvas.toDataURL('image/jpeg', 0.82);
      }

      canvas.width = 0;
      canvas.height = 0;

      pages.push({
        uid: `${docId}_p${pageNum}_${Math.random().toString(36).slice(2, 7)}`,
        docId,
        docName: file.name,
        docColorIndex: colorIndex,
        sourcePageIndex: pageNum - 1,
        rotation: 0,
        thumbnailUrl,
        width: unscaledViewport.width,
        height: unscaledViewport.height,
      });

      onProgress?.(Math.round((pageNum / numPages) * 100));
    }
  } finally {
    await loadingTask.destroy().catch(() => {});
  }

  const source: LoadedPdfSource = {
    id: docId,
    file,
    name: file.name,
    size: file.size,
    pageCount: numPages,
    colorIndex,
    coverThumbnail: pages[0]?.thumbnailUrl || '',
    bytes,
  };

  return { source, pages };
}

/**
 * Creates a blank A4 divider page thumbnail and MergePageItem
 */
export function createBlankMergePage(): MergePageItem {
  const canvas = document.createElement('canvas');
  canvas.width = 210;
  canvas.height = 297;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 210, 297);
    ctx.strokeStyle = '#e5e7eb';
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(12, 12, 186, 273);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Blank Page', 105, 152);
  }

  return {
    uid: `blank_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    docId: '__blank__',
    docName: 'Blank Page',
    docColorIndex: -1,
    sourcePageIndex: -1,
    rotation: 0,
    thumbnailUrl: canvas.toDataURL('image/png'),
    width: 595.28,
    height: 841.89,
    isBlankPage: true,
  };
}

/**
 * Attempts to load a source PDF with pdf-lib and verifies its page tree is readable
 * and unencrypted. Returns null if pdf-lib cannot safely copy lossless pages from it
 * (e.g., encrypted PDFs, hybrid/broken XRef tables, or dangling PDFDict references),
 * signaling the merger to use the resilient PDF.js reconstruction fallback instead.
 */
async function tryLoadLosslessPdf(bytes: ArrayBuffer): Promise<PDFDocument | null> {
  try {
    const pdf = await PDFDocument.load(bytes.slice(0), {
      ignoreEncryption: true,
      updateMetadata: false,
      throwOnInvalidObject: false,
    });
    // pdf-lib cannot decrypt encrypted streams/objects even when ignoreEncryption is true;
    // attempting to copy pages from an encrypted PDF triggers "Expected instance of PDFDict"
    // or outputs corrupted/blank pages. Fall back to PDF.js which decrypts transparently.
    if (pdf.isEncrypted) {
      return null;
    }
    // Validate that the catalog & page tree actually resolve cleanly
    const pages = pdf.getPages();
    if (!pages || pages.length === 0) {
      return null;
    }
    // PDFs with Optional Content Groups (layers) or XFA forms often lose content
    // when copied via pdf-lib; let PDF.js render them reliably instead.
    if (pdf.catalog.get(PDFName.of('OCProperties'))) {
      return null;
    }
    return pdf;
  } catch {
    return null;
  }
}

const DANGLING_OPTIONAL_PAGE_KEYS = [
  'Annots',
  'StructParents',
  'B',
  'AA',
  'PieceInfo',
  'Tabs',
  'Trans',
  'Dur',
  'SeparationInfo',
  'Metadata',
];

/**
 * Attempts to copy a single page losslessly via pdf-lib.
 * If direct copyPages fails due to a broken indirect reference (such as dangling
 * /Annots or /StructParents causing "Expected instance of PDFDict, but got instance of undefined"),
 * strips problematic optional metadata/annotation keys on that page and retries once.
 */
async function tryCopyPageLossless(
  mergedPdf: PDFDocument,
  srcPdf: PDFDocument,
  sourcePageIndex: number,
  rotation: number
): Promise<boolean> {
  const pageCount = srcPdf.getPageCount();
  if (sourcePageIndex < 0 || sourcePageIndex >= pageCount) {
    return false;
  }

  // Guard against pdf-lib's silent blank-page bug:
  // If /Resources is inherited from a parent /Pages node (missing on the page dict itself)
  // or /Contents is missing, pdf-lib copyPages() can silently emit a blank page.
  try {
    const rawPage = srcPdf.getPage(sourcePageIndex);
    const hasOwnResources = Boolean(rawPage.node.get(PDFName.of('Resources')));
    const hasOwnContents = Boolean(rawPage.node.get(PDFName.of('Contents')));
    if (!hasOwnResources || !hasOwnContents) {
      return false;
    }
  } catch {
    return false;
  }

  // Tier 1: Direct lossless vector copy
  try {
    const [copiedPage] = await mergedPdf.copyPages(srcPdf, [sourcePageIndex]);
    if (!copiedPage) return false;
    if (rotation !== 0) {
      const existingAngle = copiedPage.getRotation().angle || 0;
      copiedPage.setRotation(degrees((existingAngle + rotation) % 360));
    }
    mergedPdf.addPage(copiedPage);
    return true;
  } catch {
    // Fall through to Tier 2 sanitized copy
  }

  // Tier 2: Strip optional page dictionary keys that frequently contain broken PDFDict refs
  try {
    const srcPage = srcPdf.getPage(sourcePageIndex);
    for (const key of DANGLING_OPTIONAL_PAGE_KEYS) {
      try {
        srcPage.node.delete(PDFName.of(key));
      } catch {
        // Ignore individual key deletion errors
      }
    }
    const [copiedPage] = await mergedPdf.copyPages(srcPdf, [sourcePageIndex]);
    if (!copiedPage) return false;
    if (rotation !== 0) {
      const existingAngle = copiedPage.getRotation().angle || 0;
      copiedPage.setRotation(degrees((existingAngle + rotation) % 360));
    }
    mergedPdf.addPage(copiedPage);
    return true;
  } catch {
    return false;
  }
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode PDF page image'));
          return;
        }
        try {
          const buf = await blob.arrayBuffer();
          resolve(new Uint8Array(buf));
        } catch (err) {
          reject(err);
        }
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Tier 3 Fallback: Renders a problematic/encrypted/malformed PDF page at high print resolution
 * using Mozilla PDF.js and embeds it into the merged PDF at exact original point dimensions.
 */
async function appendPageViaPdfJs(
  mergedPdf: PDFDocument,
  pdfJsDoc: pdfjsLib.PDFDocumentProxy,
  sourcePageIndex: number,
  rotation: number
): Promise<void> {
  const pageNum = Math.min(Math.max(1, sourcePageIndex + 1), pdfJsDoc.numPages);
  const page = await pdfJsDoc.getPage(pageNum);
  const unscaledViewport = page.getViewport({ scale: 1 });

  const maxDimension = Math.max(unscaledViewport.width, unscaledViewport.height, 1);
  // Crisp ~2.25x print-grade resolution, capped at 2400px longest side to keep RAM bounded
  const renderScale = Math.max(1.25, Math.min(2.25, 2400 / maxDimension));
  const renderViewport = page.getViewport({ scale: renderScale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(renderViewport.width));
  canvas.height = Math.max(1, Math.floor(renderViewport.height));
  const ctx = canvas.getContext('2d', { alpha: false });

  if (!ctx) {
    throw new Error('Browser canvas context unavailable');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvasContext: ctx,
    viewport: renderViewport,
    canvas,
  } as unknown as Parameters<typeof page.render>[0]).promise;

  const jpgBytes = await canvasToJpegBytes(canvas, 0.92);
  canvas.width = 0;
  canvas.height = 0;

  const embeddedImage = await mergedPdf.embedJpg(jpgBytes);
  const newPage = mergedPdf.addPage([unscaledViewport.width, unscaledViewport.height]);
  newPage.drawImage(embeddedImage, {
    x: 0,
    y: 0,
    width: unscaledViewport.width,
    height: unscaledViewport.height,
  });

  if (rotation !== 0) {
    newPage.setRotation(degrees(rotation % 360));
  }
}

function applyMergeMetadata(mergedPdf: PDFDocument, options: MergePdfOptions): void {
  if (options.stripMetadata) {
    mergedPdf.setTitle('');
    mergedPdf.setAuthor('');
    mergedPdf.setSubject('');
    mergedPdf.setKeywords([]);
    mergedPdf.setProducer('');
    mergedPdf.setCreator('');
  } else {
    mergedPdf.setTitle(options.outputFilename.replace(/\.pdf$/i, ''));
  }
}

/**
 * Merges the ordered pages from multiple source PDFs into a single PDF.
 * Uses lossless vector copying via pdf-lib wherever supported, and automatically
 * falls back to sanitized copying or high-DPI PDF.js reconstruction for encrypted,
 * hybrid-XRef, or malformed PDFs that would otherwise fail in pdf-lib.
 */
export async function mergePdfPages(
  sources: Record<string, LoadedPdfSource>,
  orderedPages: MergePageItem[],
  options: MergePdfOptions,
  onProgress?: (percent: number) => void
): Promise<MergePdfResult> {
  if (orderedPages.length === 0) {
    throw new Error('Add at least one page to merge');
  }

  onProgress?.(5);

  const mergedPdf = await PDFDocument.create();
  const loadedPdfCache = new Map<string, PDFDocument | null>();
  const pdfJsCache = new Map<
    string,
    { doc: pdfjsLib.PDFDocumentProxy; task: pdfjsLib.PDFDocumentLoadingTask }
  >();
  const usedDocIds = new Set<string>();

  const getPdfJsDoc = async (docId: string): Promise<pdfjsLib.PDFDocumentProxy | null> => {
    const cached = pdfJsCache.get(docId);
    if (cached) return cached.doc;
    const src = sources[docId];
    if (!src) return null;
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(src.bytes.slice(0)),
      cMapUrl: CMAP_URL,
      cMapPacked: true,
      standardFontDataUrl: STANDARD_FONT_URL,
      wasmUrl: WASM_URL,
    });
    const doc = await loadingTask.promise;
    pdfJsCache.set(docId, { doc, task: loadingTask });
    return doc;
  };

  try {
    // Pre-load only the source PDFs referenced by remaining pages
    const uniqueDocIds = Array.from(
      new Set(orderedPages.filter((p) => !p.isBlankPage).map((p) => p.docId))
    );

    for (let i = 0; i < uniqueDocIds.length; i++) {
      const docId = uniqueDocIds[i];
      const src = sources[docId];
      if (!src) continue;
      const pdf = await tryLoadLosslessPdf(src.bytes);
      loadedPdfCache.set(docId, pdf);
      usedDocIds.add(docId);
      onProgress?.(5 + Math.round(((i + 1) / Math.max(1, uniqueDocIds.length)) * 25));
    }

    // Copy pages in exact visual order and apply individual rotations
    for (let i = 0; i < orderedPages.length; i++) {
      const item = orderedPages[i];

      if (item.isBlankPage) {
        mergedPdf.addPage([595.28, 841.89]); // Standard A4 blank page
      } else {
        const srcPdf = loadedPdfCache.get(item.docId) ?? null;
        let copied = false;

        if (srcPdf) {
          copied = await tryCopyPageLossless(
            mergedPdf,
            srcPdf,
            item.sourcePageIndex,
            item.rotation
          );
        }

        if (!copied) {
          const pdfJsDoc = await getPdfJsDoc(item.docId);
          if (pdfJsDoc) {
            await appendPageViaPdfJs(mergedPdf, pdfJsDoc, item.sourcePageIndex, item.rotation);
          }
        }
      }

      onProgress?.(30 + Math.round(((i + 1) / orderedPages.length) * 58));
    }

    applyMergeMetadata(mergedPdf, options);
    onProgress?.(90);

    let mergedBytes: Uint8Array;
    try {
      mergedBytes = await mergedPdf.save({
        useObjectStreams: options.optimizeStreams,
        addDefaultPage: false,
      });
    } catch {
      try {
        mergedBytes = await mergedPdf.save({
          useObjectStreams: false,
          addDefaultPage: false,
        });
      } catch {
        // Final safety net: rebuild completely clean PDF via PDF.js if a malformed
        // object from one of the source PDFs corrupted pdf-lib's serializer
        const cleanPdf = await PDFDocument.create();
        for (let i = 0; i < orderedPages.length; i++) {
          const item = orderedPages[i];
          if (item.isBlankPage) {
            cleanPdf.addPage([595.28, 841.89]);
          } else {
            const pdfJsDoc = await getPdfJsDoc(item.docId);
            if (pdfJsDoc) {
              await appendPageViaPdfJs(cleanPdf, pdfJsDoc, item.sourcePageIndex, item.rotation);
            }
          }
        }
        applyMergeMetadata(cleanPdf, options);
        mergedBytes = await cleanPdf.save({
          useObjectStreams: options.optimizeStreams,
          addDefaultPage: false,
        });
      }
    }

    const blob = new Blob([mergedBytes as unknown as BlobPart], { type: 'application/pdf' });
    const rawName = options.outputFilename.trim() || 'Merged_Document';
    const filename = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
    const previewUrl = URL.createObjectURL(blob);

    onProgress?.(100);

    return {
      blob,
      filename,
      totalPages: orderedPages.length,
      sourceDocCount: usedDocIds.size,
      sizeBytes: blob.size,
      previewUrl,
    };
  } finally {
    await Promise.allSettled(Array.from(pdfJsCache.values()).map((entry) => entry.task.destroy()));
  }
}

/**
 * Generates a second distinct sample PDF so users can immediately try multi-PDF merging
 */
export async function createSecondSamplePdf(): Promise<File> {
  const pdfDoc = await PDFDocument.create();
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Page 1 — Executive Sign-Off Sheet
  const p1 = pdfDoc.addPage([595.28, 841.89]);
  p1.drawRectangle({ x: 40, y: 720, width: 515, height: 80, color: rgb(0.06, 0.34, 0.25) });
  p1.drawText('Executive Summary & Approval Addendum', {
    x: 60,
    y: 758,
    size: 18,
    font: bold,
    color: rgb(1, 1, 1),
  });
  p1.drawText('Document Part B · Sign-Off & Budget Allocation', {
    x: 60,
    y: 736,
    size: 11,
    font: regular,
    color: rgb(0.78, 0.96, 0.88),
  });

  const sections = [
    '1. Capital Expenditure Approval: Confirmed for Q1–Q4 rollout.',
    '2. Security & Compliance Audit: Passed SOC 2 Type II verification.',
    '3. Regional Expansion Plan: Europe West & North America East clusters.',
    '4. Final Delivery Sign-Off: Approved by Operations & Finance leads.',
  ];
  sections.forEach((line, idx) => {
    p1.drawText(line, {
      x: 55,
      y: 660 - idx * 42,
      size: 11,
      font: regular,
      color: rgb(0.15, 0.18, 0.22),
    });
  });

  // Page 2 — Compliance Appendix
  const p2 = pdfDoc.addPage([595.28, 841.89]);
  p2.drawText('Schedule C: Signature & Distribution Record', {
    x: 50,
    y: 775,
    size: 15,
    font: bold,
    color: rgb(0.06, 0.34, 0.25),
  });
  for (let i = 0; i < 6; i++) {
    const y = 710 - i * 65;
    p2.drawRectangle({ x: 50, y: y - 16, width: 495, height: 42, color: rgb(0.96, 0.98, 0.97) });
    p2.drawText(`Reviewer #${i + 1} — Approved & Archived`, {
      x: 66,
      y: y,
      size: 10,
      font: regular,
      color: rgb(0.2, 0.25, 0.28),
    });
  }

  const bytes = await pdfDoc.save({ useObjectStreams: true });
  return new File([bytes as unknown as BlobPart], 'Executive_Approval_Addendum.pdf', {
    type: 'application/pdf',
  });
}
