export type FileTypeCategory = 'image' | 'video' | 'pdf' | 'presentation' | 'document' | 'other';

export type CompressionMode = 'lossless' | 'balanced' | 'extreme' | 'target_size';

export interface CompressionOptions {
  mode: CompressionMode;
  quality: number; // 0.1 to 1.0 (e.g. 0.85 for lossless, 0.72 for balanced, 0.50 for extreme)
  targetSizeMB?: number; // Target max size in megabytes
  maxWidthOrHeight: number; // e.g. 3840 (lossless), 1920 (balanced), 1280 (extreme)
  convertImagesToWebP: boolean;
  stripMetadata: boolean;
  pdfCompressStreams: boolean;
  officeOptimizeMedia: boolean;
  videoResolution: 'original' | '1080p' | '720p' | '480p';
  videoBitrateKbps: number;
  videoPreserveAudio: boolean;
  videoFps: 30 | 60;
}

export interface FileItem {
  id: string;
  file: File;
  name: string;
  originalSize: number;
  typeCategory: FileTypeCategory;
  mimeType: string;
  previewUrl?: string;
  status: 'idle' | 'compressing' | 'completed' | 'error';
  progress: number; // 0 to 100
  statusText?: string;
  compressedBlob?: Blob;
  compressedSize?: number;
  compressedUrl?: string;
  compressedName?: string;
  savingsPercent?: number;
  durationMs?: number;
  stats?: {
    details?: string;
    itemsOptimized?: number;
    resolutionBefore?: string;
    resolutionAfter?: string;
    notes?: string;
  };
  error?: string;
  customOptions?: Partial<CompressionOptions>;
}

export const DEFAULT_COMPRESSION_OPTIONS: CompressionOptions = {
  mode: 'balanced',
  quality: 0.75,
  maxWidthOrHeight: 1920,
  convertImagesToWebP: false,
  stripMetadata: true,
  pdfCompressStreams: true,
  officeOptimizeMedia: true,
  videoResolution: '1080p',
  videoBitrateKbps: 3500,
  videoPreserveAudio: true,
  videoFps: 30,
};

export const PRESET_OPTIONS: Record<CompressionMode, Partial<CompressionOptions>> = {
  lossless: {
    mode: 'lossless',
    quality: 0.88,
    maxWidthOrHeight: 3840,
    stripMetadata: true,
    videoResolution: 'original',
    videoBitrateKbps: 6000,
    videoPreserveAudio: true,
  },
  balanced: {
    mode: 'balanced',
    quality: 0.75,
    maxWidthOrHeight: 1920,
    stripMetadata: true,
    videoResolution: '1080p',
    videoBitrateKbps: 3500,
    videoPreserveAudio: true,
  },
  extreme: {
    mode: 'extreme',
    quality: 0.52,
    maxWidthOrHeight: 1280,
    stripMetadata: true,
    videoResolution: '720p',
    videoBitrateKbps: 1500,
    videoPreserveAudio: true,
  },
  target_size: {
    mode: 'target_size',
    quality: 0.68,
    targetSizeMB: 10,
    maxWidthOrHeight: 1920,
    stripMetadata: true,
    videoResolution: '1080p',
    videoBitrateKbps: 2500,
    videoPreserveAudio: true,
  },
};
