import { FileTypeCategory } from '../types/compressor';

export function formatBytes(bytes: number, decimals: number = 2): string {
  if (bytes === 0) return '0 B';
  if (bytes < 0) return '-' + formatBytes(-bytes, decimals);
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const val = parseFloat((bytes / Math.pow(k, i)).toFixed(dm));
  return `${val} ${sizes[i]}`;
}

export function getFileCategory(file: File): FileTypeCategory {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();

  // Images
  if (
    type.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|avif|gif|svg|bmp|ico|tiff)$/.test(name)
  ) {
    return 'image';
  }

  // Videos
  if (
    type.startsWith('video/') ||
    /\.(mp4|webm|mov|mkv|avi|m4v|ogv)$/.test(name)
  ) {
    return 'video';
  }

  // PDF
  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    return 'pdf';
  }

  // Presentations (PPT, PPTX, ODP, KEY)
  if (
    name.endsWith('.pptx') ||
    name.endsWith('.ppt') ||
    name.endsWith('.odp') ||
    name.endsWith('.key') ||
    type.includes('presentation') ||
    type.includes('powerpoint')
  ) {
    return 'presentation';
  }

  // Word Documents (DOCX, DOC, ODT, RTF, TXT, MD)
  if (
    name.endsWith('.docx') ||
    name.endsWith('.doc') ||
    name.endsWith('.odt') ||
    name.endsWith('.rtf') ||
    name.endsWith('.txt') ||
    name.endsWith('.md') ||
    name.endsWith('.json') ||
    name.endsWith('.csv') ||
    type.includes('wordprocessingml') ||
    type.includes('msword')
  ) {
    return 'document';
  }

  return 'other';
}

export function getFileExtension(filename: string): string {
  const parts = filename.split('.');
  if (parts.length > 1) {
    return parts.pop()!.toLowerCase();
  }
  return '';
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}
