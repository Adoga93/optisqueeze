import JSZip from 'jszip';
import { CompressionOptions } from '../../types/compressor';

export interface OfficeCompressionResult {
  blob: Blob;
  outputName: string;
  mediaOptimizedCount: number;
  notes: string;
}

export async function compressOfficeDocument(
  file: File,
  options: CompressionOptions,
  onProgress?: (percent: number) => void
): Promise<OfficeCompressionResult> {
  onProgress?.(10);
  const arrayBuffer = await file.arrayBuffer();
  onProgress?.(25);

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(arrayBuffer);
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to read document archive: ${errorMsg}`);
  }

  onProgress?.(35);

  // Identify media files inside ppt/media or word/media or xl/media
  const mediaFiles: { path: string; name: string }[] = [];
  zip.forEach((relativePath) => {
    const lower = relativePath.toLowerCase();
    if (
      (lower.startsWith('ppt/media/') ||
        lower.startsWith('word/media/') ||
        lower.startsWith('xl/media/')) &&
      /\.(jpe?g|png|bmp|tiff|webp)$/.test(lower)
    ) {
      mediaFiles.push({ path: relativePath, name: relativePath });
    }
  });

  let optimizedCount = 0;
  const totalMedia = mediaFiles.length;

  if (options.officeOptimizeMedia && totalMedia > 0) {
    for (let i = 0; i < totalMedia; i++) {
      const mediaItem = mediaFiles[i];
      try {
        const fileData = await zip.file(mediaItem.path)?.async('blob');
        if (fileData) {
          const optimizedMedia = await optimizeEmbeddedImage(fileData, options);
          // Only replace if optimized image is actually smaller!
          if (optimizedMedia.size < fileData.size) {
            zip.file(mediaItem.path, optimizedMedia);
            optimizedCount++;
          }
        }
      } catch (e) {
        console.warn(`Could not optimize media item ${mediaItem.path}:`, e);
      }

      const progressPercent = 35 + Math.round(((i + 1) / totalMedia) * 45);
      onProgress?.(progressPercent);
    }
  }

  // Optimize or strip bulky docProps/thumbnail.jpeg if present
  if (options.mode === 'extreme' || options.stripMetadata) {
    const thumbnail = zip.file('docProps/thumbnail.jpeg');
    if (thumbnail) {
      // Remove bloated preview thumbnail
      zip.remove('docProps/thumbnail.jpeg');
    }
  }

  onProgress?.(85);

  // Re-package entire document with maximum Deflate level 9
  const compressedBlob = await zip.generateAsync(
    {
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: {
        level: 9, // Maximum deflate squeeze
      },
    },
    (metadata) => {
      onProgress?.(85 + Math.round(metadata.percent * 0.15));
    }
  );

  const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
  const ext = file.name.substring(file.name.lastIndexOf('.'));
  const outputName = `${baseName}_min${ext}`;

  onProgress?.(100);

  return {
    blob: compressedBlob,
    outputName,
    mediaOptimizedCount: optimizedCount,
    notes:
      totalMedia > 0
        ? `Optimized ${optimizedCount} of ${totalMedia} embedded high-res assets & max Deflate Level 9 applied`
        : `Applied max Deflate Level 9 compression to XML package structures`,
  };
}

async function optimizeEmbeddedImage(
  imageBlob: Blob,
  options: CompressionOptions
): Promise<Blob> {
  const url = URL.createObjectURL(imageBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Image decode error'));
      image.src = url;
    });

    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;

    // For presentation/document slides, 1920x1080 or 1280x720 is exceptionally crisp.
    const maxDim = options.maxWidthOrHeight;
    let targetW = origW;
    let targetH = origH;

    if (origW > maxDim || origH > maxDim) {
      if (origW > origH) {
        targetW = maxDim;
        targetH = Math.round((origH * maxDim) / origW);
      } else {
        targetH = maxDim;
        targetW = Math.round((origW * maxDim) / origH);
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return imageBlob;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const isPng = imageBlob.type === 'image/png';

    if (!isPng) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Keep format compatible with OpenXML standard
    // JPEG for photos; for PNG, if extreme mode, convert to optimized JPEG or keep PNG
    const outputType = isPng ? 'image/png' : 'image/jpeg';
    const quality = options.quality;

    return await new Promise<Blob>((resolve) => {
      canvas.toBlob(
        (b) => {
          if (b && b.size < imageBlob.size) resolve(b);
          else resolve(imageBlob);
        },
        outputType,
        quality
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
