import JSZip from 'jszip';
import { ConversionResult, ConvertedPageImage } from '../../types/converter';

/**
 * Extracts all slide images and graphics from a PowerPoint presentation (.pptx)
 */
export async function extractImagesFromPptx(
  file: File,
  onProgress?: (percent: number) => void
): Promise<ConversionResult> {
  onProgress?.(15);
  const arrayBuffer = await file.arrayBuffer();
  onProgress?.(30);

  const zip = await JSZip.loadAsync(arrayBuffer);
  const imageFiles: { path: string; name: string }[] = [];

  zip.forEach((path) => {
    if (path.toLowerCase().startsWith('ppt/media/') && /\.(png|jpe?g|webp|emf|wmf)$/i.test(path)) {
      imageFiles.push({ path, name: path.split('/').pop() || path });
    }
  });

  const pageImages: ConvertedPageImage[] = [];
  const total = imageFiles.length;

  for (let i = 0; i < total; i++) {
    const item = imageFiles[i];
    const blob = await zip.file(item.path)?.async('blob');
    if (blob) {
      const dataUrl = URL.createObjectURL(blob);
      pageImages.push({
        pageNumber: i + 1,
        blob,
        dataUrl,
        width: 0,
        height: 0,
        filename: item.name,
      });
    }
    onProgress?.(30 + Math.round(((i + 1) / total) * 60));
  }

  // Create a ZIP archive containing all extracted slide images
  const outZip = new JSZip();
  for (const img of pageImages) {
    outZip.file(img.filename, img.blob);
  }
  const zipBlob = await outZip.generateAsync({ type: 'blob' });

  const baseName = file.name.replace(/\.[^/.]+$/, '');
  onProgress?.(100);

  return {
    blob: zipBlob,
    filename: `${baseName}_extracted_media.zip`,
    mimeType: 'application/zip',
    pageImages,
    totalPages: pageImages.length,
    notes: `Extracted ${pageImages.length} high-res graphic asset(s) from slides`,
  };
}

/**
 * Captures a high-resolution snapshot / poster frame from a video
 */
export async function captureVideoFrame(
  file: File,
  timeSec: number = 0,
  format: 'png' | 'jpeg' = 'png'
): Promise<ConversionResult> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.crossOrigin = 'anonymous';

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Failed to load video'));
    });

    video.currentTime = Math.min(timeSec, video.duration || 1);

    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
    });

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context error');

    ctx.drawImage(video, 0, 0);

    const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b!), mime, 0.95);
    });

    const baseName = file.name.replace(/\.[^/.]+$/, '');
    const filename = `${baseName}_frame.${format === 'jpeg' ? 'jpg' : 'png'}`;

    return {
      blob,
      filename,
      mimeType: mime,
      notes: `Captured video poster frame at ${timeSec.toFixed(1)}s (${canvas.width} × ${canvas.height} px)`,
    };
  } finally {
    video.pause();
    URL.revokeObjectURL(url);
  }
}

/**
 * Converts JSON to CSV or CSV to JSON
 */
export async function convertDataFormat(
  file: File,
  targetFormat: 'csv' | 'json'
): Promise<ConversionResult> {
  const text = await file.text();
  const baseName = file.name.replace(/\.[^/.]+$/, '');

  if (targetFormat === 'csv') {
    // JSON to CSV
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    if (arr.length === 0) throw new Error('JSON is empty');

    const headers = Object.keys(arr[0]);
    const rows = arr.map((row) =>
      headers
        .map((h) => {
          const val = row[h] !== undefined ? String(row[h]) : '';
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',')
    );

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });

    return {
      blob,
      filename: `${baseName}.csv`,
      mimeType: 'text/csv',
      notes: `Converted ${arr.length} JSON record(s) to CSV table`,
    };
  } else {
    // CSV to JSON
    const lines = text.split('\n').filter((l) => l.trim().length > 0);
    if (lines.length < 2) throw new Error('CSV must have at least headers and one row');

    const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
    const records = lines.slice(1).map((line) => {
      const values = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = values[idx] || '';
      });
      return obj;
    });

    const jsonContent = JSON.stringify(records, null, 2);
    const blob = new Blob([jsonContent], { type: 'application/json' });

    return {
      blob,
      filename: `${baseName}.json`,
      mimeType: 'application/json',
      notes: `Converted ${records.length} CSV rows to JSON array`,
    };
  }
}
