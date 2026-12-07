import { CompressionOptions } from '../../types/compressor';

export interface ImageCompressionResult {
  blob: Blob;
  outputName: string;
  widthBefore: number;
  heightBefore: number;
  widthAfter: number;
  heightAfter: number;
  mimeType: string;
}

export async function compressImage(
  file: File,
  options: CompressionOptions,
  onProgress?: (percent: number) => void
): Promise<ImageCompressionResult> {
  onProgress?.(10);

  const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
  if (isSvg) {
    return compressSvg(file, options, onProgress);
  }

  // Load image into an HTMLImageElement
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to decode image file'));
      image.src = objectUrl;
    });

    onProgress?.(30);

    const origWidth = img.naturalWidth || img.width;
    const origHeight = img.naturalHeight || img.height;

    // Determine target dimensions
    let targetWidth = origWidth;
    let targetHeight = origHeight;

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

    // Determine output format
    const origExt = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    let outputMime = file.type;
    let extension = origExt;

    if (options.convertImagesToWebP) {
      outputMime = 'image/webp';
      extension = '.webp';
    } else if (file.type === 'image/png') {
      // Check if image contains alpha or if mode is extreme
      if (options.mode === 'extreme') {
        outputMime = 'image/webp';
        extension = '.webp';
      } else {
        outputMime = 'image/png';
      }
    } else if (!outputMime || outputMime === 'application/octet-stream') {
      outputMime = 'image/jpeg';
      extension = '.jpg';
    }

    onProgress?.(50);

    // Render onto canvas with multi-step downscale if reducing by >50%
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // White background for JPEGs to prevent black alpha halos
    if (outputMime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    onProgress?.(70);

    // Handle target size mode vs standard quality mode
    let compressedBlob: Blob;
    let quality = options.quality;

    if (options.mode === 'target_size' && options.targetSizeMB) {
      const targetSizeBytes = options.targetSizeMB * 1024 * 1024;
      compressedBlob = await binarySearchQuality(canvas, outputMime, targetSizeBytes, 0.2, 0.95);
    } else {
      compressedBlob = await canvasToBlob(canvas, outputMime, quality);
      
      // If result is surprisingly larger than original (e.g. tiny PNG converted to JPEG), fallback or clamp
      if (compressedBlob.size > file.size && options.mode !== 'lossless') {
        // Try webp or higher compression
        const webpBlob = await canvasToBlob(canvas, 'image/webp', quality * 0.9);
        if (webpBlob.size < file.size) {
          compressedBlob = webpBlob;
          outputMime = 'image/webp';
          extension = '.webp';
        }
      }
    }

    onProgress?.(100);

    const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
    const outputName = `${baseName}_min${extension}`;

    return {
      blob: compressedBlob,
      outputName,
      widthBefore: origWidth,
      heightBefore: origHeight,
      widthAfter: targetWidth,
      heightAfter: targetHeight,
      mimeType: outputMime,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function compressSvg(
  file: File,
  _options: CompressionOptions,
  onProgress?: (percent: number) => void
): Promise<ImageCompressionResult> {
  const text = await file.text();
  onProgress?.(40);

  // SVG minification: strip XML comments, doctype, redundant whitespace, format decimals
  let minified = text
    .replace(/<!--[\s\S]*?-->/g, '') // remove comments
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '') // remove doctype
    .replace(/<\?xml[\s\S]*?\?>/gi, '') // remove xml declaration
    .replace(/\s+/g, ' ') // collapse multi-space
    .replace(/>\s+</g, '><') // remove space between tags
    .trim();

  // Round excessive floating point numbers in SVG paths (e.g. 142.34829183 -> 142.35)
  minified = minified.replace(/(\d+\.\d{3,})/g, (match) => {
    return parseFloat(match).toFixed(2);
  });

  onProgress?.(90);

  const blob = new Blob([minified], { type: 'image/svg+xml' });
  const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;

  return {
    blob,
    outputName: `${baseName}_min.svg`,
    widthBefore: 0,
    heightBefore: 0,
    widthAfter: 0,
    heightAfter: 0,
    mimeType: 'image/svg+xml',
  };
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas export to blob failed'));
      },
      mimeType,
      quality
    );
  });
}

async function binarySearchQuality(
  canvas: HTMLCanvasElement,
  mimeType: string,
  targetBytes: number,
  minQ: number,
  maxQ: number
): Promise<Blob> {
  let low = minQ;
  let high = maxQ;
  let bestBlob: Blob | null = null;

  for (let i = 0; i < 5; i++) {
    const mid = (low + high) / 2;
    const blob = await canvasToBlob(canvas, mimeType, mid);
    bestBlob = blob;

    if (blob.size <= targetBytes) {
      // Under target, try to increase quality
      low = mid;
    } else {
      // Over target, lower quality
      high = mid;
    }
  }

  return bestBlob || canvasToBlob(canvas, mimeType, 0.5);
}
