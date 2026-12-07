import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export type EditorTool = 'select' | 'text' | 'whiteout' | 'redact' | 'signature' | 'pen' | 'highlight';

export interface TextAnnotation {
  id: string;
  type: 'text';
  pageIndex: number;
  x: number; // normalized 0..1 from left
  y: number; // normalized 0..1 from top
  text: string;
  fontSize: number; // in PDF points (approx at 72dpi)
  color: string; // hex
}

export interface BoxAnnotation {
  id: string;
  type: 'whiteout';
  pageIndex: number;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  color: string; // #ffffff or #111111
}

export interface SignatureAnnotation {
  id: string;
  type: 'signature';
  pageIndex: number;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  dataUrl: string; // PNG data URL
}

export interface StrokeAnnotation {
  id: string;
  type: 'stroke';
  pageIndex: number;
  points: { x: number; y: number }[]; // normalized 0..1
  color: string;
  lineWidth: number;
  opacity: number;
}

export type PdfAnnotation =
  | TextAnnotation
  | BoxAnnotation
  | SignatureAnnotation
  | StrokeAnnotation;

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 0, g: 0, b: 0 };
  return {
    r: parseInt(clean.slice(0, 2), 16) / 255,
    g: parseInt(clean.slice(2, 4), 16) / 255,
    b: parseInt(clean.slice(4, 6), 16) / 255,
  };
}

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2713/g, 'v')
    .replace(/[^\x20-\x7E\xA0-\xFF\n\r\t]/g, ' ');
}

export interface ExportEditedPdfOptions {
  annotations: PdfAnnotation[];
  deletedPages: Set<number>;
  flattenWhiteouts: boolean;
  onProgress?: (percent: number) => void;
}

/**
 * Applies all user annotations (signatures, whiteouts/redactions, text, strokes)
 * and page deletions to a PDF 100% client-side.
 */
export async function exportEditedPdf(
  file: File,
  options: ExportEditedPdfOptions
): Promise<{ blob: Blob; filename: string; pageCount: number }> {
  const { annotations, deletedPages, flattenWhiteouts, onProgress } = options;
  onProgress?.(10);

  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const pdfDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const originalCount = pdfDoc.getPageCount();
  const keptIndices: number[] = [];
  for (let i = 0; i < originalCount; i++) {
    if (!deletedPages.has(i)) keptIndices.push(i);
  }

  if (keptIndices.length === 0) {
    throw new Error('Cannot export an empty PDF. Keep at least one page.');
  }

  // Optional secure redaction: rasterize pages that contain whiteout/redact boxes
  // so underlying text cannot be selected or copied.
  let pdfjsDoc: pdfjsLib.PDFDocumentProxy | null = null;
  const pagesWithWhiteout = new Set(
    annotations.filter((a) => a.type === 'whiteout').map((a) => a.pageIndex)
  );

  if (flattenWhiteouts && pagesWithWhiteout.size > 0) {
    pdfjsDoc = await pdfjsLib.getDocument({
      data: rawBytes.slice(),
      cMapUrl: 'https://unpkg.com/pdfjs-dist@6.4.299/cmaps/',
      cMapPacked: true,
    }).promise;
  }

  for (let k = 0; k < keptIndices.length; k++) {
    const origIdx = keptIndices[k];
    const page = pdfDoc.getPage(origIdx);
    const { width: pageW, height: pageH } = page.getSize();
    const pageAnnots = annotations.filter((a) => a.pageIndex === origIdx);

    if (flattenWhiteouts && pdfjsDoc && pagesWithWhiteout.has(origIdx)) {
      const pdfjsPage = await pdfjsDoc.getPage(origIdx + 1);
      const scale = 2;
      const viewport = pdfjsPage.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await pdfjsPage.render({ canvasContext: ctx, viewport, canvas }).promise;
        // Bake whiteout/redaction rectangles into the rasterized page
        for (const a of pageAnnots) {
          if (a.type !== 'whiteout') continue;
          ctx.fillStyle = a.color;
          ctx.fillRect(
            a.x * canvas.width,
            a.y * canvas.height,
            a.width * canvas.width,
            a.height * canvas.height
          );
        }
        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/png')
        );
        if (pngBlob) {
          const embedded = await pdfDoc.embedPng(new Uint8Array(await pngBlob.arrayBuffer()));
          page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
        }
      }
    } else {
      // Vector whiteout/redaction rectangles
      for (const a of pageAnnots) {
        if (a.type !== 'whiteout') continue;
        const c = hexToRgb(a.color);
        page.drawRectangle({
          x: a.x * pageW,
          y: pageH - (a.y + a.height) * pageH,
          width: a.width * pageW,
          height: a.height * pageH,
          color: rgb(c.r, c.g, c.b),
        });
      }
    }

    // Draw strokes (pen & highlighter)
    for (const a of pageAnnots) {
      if (a.type !== 'stroke' || a.points.length < 2) continue;
      const c = hexToRgb(a.color);
      for (let i = 1; i < a.points.length; i++) {
        const p1 = a.points[i - 1];
        const p2 = a.points[i];
        page.drawLine({
          start: { x: p1.x * pageW, y: pageH - p1.y * pageH },
          end: { x: p2.x * pageW, y: pageH - p2.y * pageH },
          thickness: a.lineWidth,
          color: rgb(c.r, c.g, c.b),
          opacity: a.opacity,
        });
      }
    }

    // Draw signatures
    for (const a of pageAnnots) {
      if (a.type !== 'signature') continue;
      const res = await fetch(a.dataUrl);
      const imgBytes = new Uint8Array(await res.arrayBuffer());
      const embedded = a.dataUrl.includes('image/jpeg')
        ? await pdfDoc.embedJpg(imgBytes)
        : await pdfDoc.embedPng(imgBytes);
      page.drawImage(embedded, {
        x: a.x * pageW,
        y: pageH - (a.y + a.height) * pageH,
        width: a.width * pageW,
        height: a.height * pageH,
      });
    }

    // Draw text annotations
    for (const a of pageAnnots) {
      if (a.type !== 'text' || !a.text.trim()) continue;
      const c = hexToRgb(a.color);
      const lines = sanitizeWinAnsi(a.text).split('\n');
      let ly = pageH - a.y * pageH - a.fontSize;
      for (const line of lines) {
        if (line) {
          page.drawText(line, {
            x: a.x * pageW,
            y: ly,
            size: a.fontSize,
            font,
            color: rgb(c.r, c.g, c.b),
          });
        }
        ly -= a.fontSize * 1.25;
      }
    }

    onProgress?.(15 + Math.round(((k + 1) / keptIndices.length) * 75));
  }

  // Remove deleted pages from back to front
  for (let i = originalCount - 1; i >= 0; i--) {
    if (deletedPages.has(i)) {
      pdfDoc.removePage(i);
    }
  }

  const outBytes = await pdfDoc.save();
  const blob = new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
  const baseName = file.name.replace(/\.pdf$/i, '');

  onProgress?.(100);
  return {
    blob,
    filename: `${baseName}_edited.pdf`,
    pageCount: pdfDoc.getPageCount(),
  };
}
