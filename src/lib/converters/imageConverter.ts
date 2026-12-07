import { PDFDocument } from 'pdf-lib';
import { ImageConvertOptions, ConversionResult, ImagesToPdfOptions } from '../../types/converter';

/**
 * Converts any image (PNG, WebP, SVG, BMP, TIFF) to JPEG, PNG, or WebP
 */
export async function convertImageFormat(
  file: File,
  options: ImageConvertOptions,
  onProgress?: (percent: number) => void
): Promise<ConversionResult> {
  onProgress?.(10);
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to load image for conversion'));
      image.src = objectUrl;
    });

    onProgress?.(40);

    const origWidth = img.naturalWidth || img.width;
    const origHeight = img.naturalHeight || img.height;

    let targetWidth = origWidth;
    let targetHeight = origHeight;

    if (options.maxWidthOrHeight) {
      const maxDim = options.maxWidthOrHeight;
      if (origWidth > maxDim || origHeight > maxDim) {
        if (origWidth > origHeight) {
          targetWidth = maxDim;
          targetHeight = Math.round((origHeight * maxDim) / origWidth);
        } else {
          targetHeight = maxDim;
          targetWidth = Math.round((origWidth * maxDim) / origHeight);
        }
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create canvas 2D context');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // If target is JPEG, fill background (default #ffffff) to handle transparency
    if (options.targetFormat === 'jpeg') {
      ctx.fillStyle = options.backgroundColor || '#ffffff';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    onProgress?.(70);

    const mimeType =
      options.targetFormat === 'jpeg'
        ? 'image/jpeg'
        : options.targetFormat === 'webp'
        ? 'image/webp'
        : 'image/png';

    const quality = options.targetFormat === 'png' ? undefined : options.quality || 0.92;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Failed to create image blob'));
        },
        mimeType,
        quality
      );
    });

    onProgress?.(95);

    const baseName = file.name.replace(/\.[^/.]+$/, '');
    const ext = options.targetFormat === 'jpeg' ? 'jpg' : options.targetFormat;
    const filename = `${baseName}.${ext}`;

    onProgress?.(100);

    return {
      blob,
      filename,
      mimeType,
      notes: `Converted to ${options.targetFormat.toUpperCase()} (${targetWidth} × ${targetHeight} px)`,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Combines one or multiple images into a unified multi-page PDF document
 */
export async function convertImagesToPdf(
  files: File[],
  options: ImagesToPdfOptions = { pageSize: 'fit_image', orientation: 'auto', margin: 20 },
  onProgress?: (percent: number) => void
): Promise<ConversionResult> {
  onProgress?.(10);
  const pdfDoc = await PDFDocument.create();

  const total = files.length;
  for (let i = 0; i < total; i++) {
    const file = files[i];
    const arrayBuffer = await file.arrayBuffer();

    let embeddedImage;
    if (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)) {
      embeddedImage = await pdfDoc.embedJpg(arrayBuffer);
    } else if (file.type === 'image/png' || /\.png$/i.test(file.name)) {
      embeddedImage = await pdfDoc.embedPng(arrayBuffer);
    } else {
      // For webp/svg/bmp/etc, convert first to png canvas
      const canvasResult = await convertImageFormat(file, {
        targetFormat: 'png',
        quality: 1,
        backgroundColor: '#ffffff',
      });
      const pngBuffer = await canvasResult.blob!.arrayBuffer();
      embeddedImage = await pdfDoc.embedPng(pngBuffer);
    }

    const { width: imgW, height: imgH } = embeddedImage;

    let pageWidth = imgW;
    let pageHeight = imgH;

    if (options.pageSize === 'a4') {
      pageWidth = 595.28;
      pageHeight = 841.89;
    } else if (options.pageSize === 'letter') {
      pageWidth = 612.0;
      pageHeight = 792.0;
    }

    const page = pdfDoc.addPage([pageWidth, pageHeight]);

    // Fit image on page with margin
    const margin = options.margin || 0;
    const maxW = pageWidth - margin * 2;
    const maxH = pageHeight - margin * 2;

    const imgAspect = imgW / imgH;
    const boxAspect = maxW / maxH;

    let drawW = maxW;
    let drawH = maxH;

    if (imgAspect > boxAspect) {
      drawW = maxW;
      drawH = maxW / imgAspect;
    } else {
      drawH = maxH;
      drawW = maxH * imgAspect;
    }

    const drawX = margin + (maxW - drawW) / 2;
    const drawY = margin + (maxH - drawH) / 2;

    page.drawImage(embeddedImage, {
      x: drawX,
      y: drawY,
      width: drawW,
      height: drawH,
    });

    onProgress?.(10 + Math.round(((i + 1) / total) * 80));
  }

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });

  const filename = files.length === 1
    ? `${files[0].name.replace(/\.[^/.]+$/, '')}.pdf`
    : `Merged_Images_${Date.now()}.pdf`;

  onProgress?.(100);

  return {
    blob,
    filename,
    mimeType: 'application/pdf',
    totalPages: total,
    notes: `Compiled ${total} image(s) into multi-page PDF`,
  };
}
