import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { CompressionOptions } from '../../types/compressor';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export interface PdfCompressionResult {
  blob: Blob;
  outputName: string;
  pageCount: number;
  notes: string;
}

async function rasterizePdfPages(
  arrayBuffer: ArrayBuffer,
  scale: number,
  jpegQuality: number,
  stripMetadata: boolean,
  onProgress?: (percent: number, statusText?: string) => void,
  progressStart = 45,
  progressEnd = 95
): Promise<{ blob: Blob; pageCount: number }> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer.slice(0)),
    cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/standard_fonts/',
    wasmUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/wasm/',
  });

  const srcDoc = await loadingTask.promise;
  const numPages = srcDoc.numPages;
  const outDoc = await PDFDocument.create();

  if (stripMetadata) {
    outDoc.setTitle('');
    outDoc.setAuthor('');
    outDoc.setSubject('');
    outDoc.setKeywords([]);
    outDoc.setProducer('');
    outDoc.setCreator('');
  }

  try {
    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const pct = Math.round(
        progressStart + ((pageNum - 1) / Math.max(1, numPages)) * (progressEnd - progressStart)
      );
      onProgress?.(pct, `Resampling page ${pageNum} of ${numPages}...`);

      const page = await srcDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1.0 });
      const renderViewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderViewport.width));
      canvas.height = Math.max(1, Math.floor(renderViewport.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        throw new Error('Could not initialize 2D canvas context for PDF page resampling');
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        viewport: renderViewport,
        canvas,
      }).promise;

      const jpegBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', jpegQuality)
      );

      // Release canvas backing memory immediately
      canvas.width = 0;
      canvas.height = 0;

      if (!jpegBlob) {
        throw new Error(`Failed to encode page ${pageNum} as JPEG`);
      }

      const jpgBytes = await jpegBlob.arrayBuffer();
      const embeddedJpg = await outDoc.embedJpg(jpgBytes);
      const outPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
      outPage.drawImage(embeddedJpg, {
        x: 0,
        y: 0,
        width: baseViewport.width,
        height: baseViewport.height,
      });
    }

    const outBytes = await outDoc.save({
      useObjectStreams: true,
      addDefaultPage: false,
    });

    return {
      blob: new Blob([outBytes as unknown as BlobPart], { type: 'application/pdf' }),
      pageCount: numPages,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export async function compressPdf(
  file: File,
  options: CompressionOptions,
  onProgress?: (percent: number, statusText?: string) => void
): Promise<PdfCompressionResult> {
  onProgress?.(8, 'Reading PDF structure...');
  const arrayBuffer = await file.arrayBuffer();
  onProgress?.(20, 'Compacting object streams...');

  try {
    // Pass 1: Lossless structural & metadata optimization
    const pdfDoc = await PDFDocument.load(arrayBuffer, {
      updateMetadata: false,
      ignoreEncryption: true,
    });

    const pageCount = pdfDoc.getPageCount();

    if (options.stripMetadata) {
      pdfDoc.setTitle('');
      pdfDoc.setAuthor('');
      pdfDoc.setSubject('');
      pdfDoc.setKeywords([]);
      pdfDoc.setProducer('');
      pdfDoc.setCreator('');
    }

    const structuralBytes = await pdfDoc.save({
      useObjectStreams: options.pdfCompressStreams,
      addDefaultPage: false,
    });

    let bestBlob = new Blob([structuralBytes as unknown as BlobPart], { type: 'application/pdf' });
    let notes = `${pageCount} page(s) · Object streams & metadata compacted`;

    onProgress?.(40, 'Evaluating embedded media density...');

    const structuralSavingsRatio = (file.size - bestBlob.size) / Math.max(1, file.size);
    const targetBytes =
      options.mode === 'target_size' && options.targetSizeMB
        ? options.targetSizeMB * 1024 * 1024
        : null;

    const needsImageCompaction =
      options.mode !== 'lossless' &&
      pageCount > 0 &&
      pageCount <= 250 &&
      (structuralSavingsRatio < 0.15 ||
        options.mode === 'extreme' ||
        (targetBytes !== null && bestBlob.size > targetBytes));

    // Pass 2: Image-heavy page resampling for scanned/slide/photo-heavy PDFs
    if (needsImageCompaction) {
      let scale = 1.5;
      let jpegQuality = Math.min(0.85, Math.max(0.45, options.quality));

      if (options.mode === 'extreme') {
        scale = 1.15;
        jpegQuality = 0.52;
      } else if (options.mode === 'target_size') {
        scale = 1.35;
        jpegQuality = 0.68;
      }

      const rasterResult = await rasterizePdfPages(
        arrayBuffer,
        scale,
        jpegQuality,
        options.stripMetadata,
        onProgress,
        45,
        88
      );

      let candidateBlob = rasterResult.blob;

      // Adaptive second pass if target_size is still exceeded
      if (targetBytes !== null && candidateBlob.size > targetBytes) {
        onProgress?.(90, 'Refining to hit target size...');
        const ratio = Math.sqrt(targetBytes / Math.max(1, candidateBlob.size));
        const refinedScale = Math.max(0.85, Math.min(1.25, scale * ratio));
        const refinedQuality = Math.max(0.38, Math.min(0.6, jpegQuality * ratio));

        const refined = await rasterizePdfPages(
          arrayBuffer,
          refinedScale,
          refinedQuality,
          options.stripMetadata,
          onProgress,
          90,
          97
        );
        if (refined.blob.size < candidateBlob.size) {
          candidateBlob = refined.blob;
        }
      }

      if (candidateBlob.size < bestBlob.size) {
        bestBlob = candidateBlob;
        notes = `${pageCount} page(s) · Image-heavy pages resampled & compacted`;
      }
    }

    // Never return a file larger than the original
    if (bestBlob.size >= file.size) {
      bestBlob = new Blob([arrayBuffer], { type: 'application/pdf' });
      notes = `${pageCount} page(s) · Already optimally compressed`;
    }

    const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
    const outputName = `${baseName}_min.pdf`;

    onProgress?.(100);

    return {
      blob: bestBlob,
      outputName,
      pageCount,
      notes,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    throw new Error(`PDF optimization failed: ${errorMsg}`);
  }
}
