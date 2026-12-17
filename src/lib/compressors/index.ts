import { CompressionOptions, FileItem } from '../../types/compressor';
import { compressImage } from './imageCompressor';
import { compressPdf } from './pdfCompressor';
import { compressOfficeDocument } from './officeCompressor';
import { compressVideo } from './videoCompressor';
import { compressTextDocument } from './textCompressor';

export async function processFileCompression(
  item: FileItem,
  globalOptions: CompressionOptions,
  onProgress: (percent: number, statusText?: string) => void
): Promise<Partial<FileItem>> {
  const options: CompressionOptions = {
    ...globalOptions,
    ...(item.customOptions || {}),
  };

  const startTime = performance.now();
  let compressedBlob: Blob;
  let compressedName: string;
  let stats: FileItem['stats'] = {};

  try {
    switch (item.typeCategory) {
      case 'image': {
        const result = await compressImage(item.file, options, onProgress);
        compressedBlob = result.blob;
        compressedName = result.outputName;
        stats = {
          resolutionBefore: `${result.widthBefore} × ${result.heightBefore} px`,
          resolutionAfter: `${result.widthAfter} × ${result.heightAfter} px`,
          details: `Resampled & stripped metadata (${result.mimeType})`,
        };
        break;
      }

      case 'pdf': {
        const result = await compressPdf(item.file, options, onProgress);
        compressedBlob = result.blob;
        compressedName = result.outputName;
        stats = {
          details: result.notes,
        };
        break;
      }

      case 'presentation':
      case 'document': {
        const name = item.name.toLowerCase();
        if (
          name.endsWith('.pptx') ||
          name.endsWith('.docx') ||
          name.endsWith('.xlsx')
        ) {
          const result = await compressOfficeDocument(item.file, options, onProgress);
          compressedBlob = result.blob;
          compressedName = result.outputName;
          stats = {
            details: result.notes,
            itemsOptimized: result.mediaOptimizedCount,
          };
        } else if (
          name.endsWith('.txt') ||
          name.endsWith('.md') ||
          name.endsWith('.json') ||
          name.endsWith('.csv') ||
          name.endsWith('.html') ||
          name.endsWith('.xml')
        ) {
          const result = await compressTextDocument(item.file, options, onProgress);
          compressedBlob = result.blob;
          compressedName = result.outputName;
          stats = {
            details: result.notes,
          };
        } else {
          // Fallback or binary deflate
          const result = await compressOfficeDocument(item.file, options, onProgress);
          compressedBlob = result.blob;
          compressedName = result.outputName;
          stats = {
            details: result.notes,
          };
        }
        break;
      }

      case 'video': {
        const result = await compressVideo(item.file, options, onProgress);
        compressedBlob = result.blob;
        compressedName = result.outputName;
        stats = {
          resolutionBefore: `${result.widthBefore} × ${result.heightBefore} px`,
          resolutionAfter: `${result.widthAfter} × ${result.heightAfter} px`,
          details: `${result.durationSec}s · ${result.notes}`,
        };
        break;
      }

      default: {
        // Generic text or binary
        const result = await compressTextDocument(item.file, options, onProgress);
        compressedBlob = result.blob;
        compressedName = result.outputName;
        stats = {
          details: result.notes,
        };
        break;
      }
    }

    const durationMs = Math.round(performance.now() - startTime);
    let finalBlob = compressedBlob;
    let finalName = compressedName;

    // Never return a file larger than the original
    if (finalBlob.size >= item.originalSize) {
      finalBlob = item.file;
      finalName = item.name;
      stats = {
        ...stats,
        details: `Already optimally compressed — kept original (${stats.details || 'no size gain'})`,
      };
    }

    const compressedSize = finalBlob.size;
    const savingsBytes = item.originalSize - compressedSize;
    const savingsPercent = Math.max(
      0,
      parseFloat(((savingsBytes / item.originalSize) * 100).toFixed(1))
    );

    const compressedUrl = URL.createObjectURL(finalBlob);

    return {
      status: 'completed',
      progress: 100,
      compressedBlob: finalBlob,
      compressedSize,
      compressedName: finalName,
      compressedUrl,
      savingsPercent,
      durationMs,
      stats,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return {
      status: 'error',
      progress: 0,
      error: errorMsg,
    };
  }
}
