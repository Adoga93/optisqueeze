export type ConversionCategory =
  | 'pdf_to_ppt'
  | 'pdf_to_images'
  | 'images_to_pdf'
  | 'image_format'
  | 'passport_photo'
  | 'pdf_to_text_docx'
  | 'pptx_to_images'
  | 'pptx_to_pdf'
  | 'docx_to_pdf'
  | 'video_convert'
  | 'data_convert';

export type ImageOutputFormat = 'jpeg' | 'png' | 'webp';

export interface PdfToImagesOptions {
  format: 'png' | 'jpeg' | 'webp';
  quality: number; // 0.1 - 1.0
  scale: number; // 1 = 72-96dpi, 1.5 = 150dpi, 2 = 300dpi (HD)
}

export interface PdfToPptOptions {
  slideLayout: 'widescreen' | 'standard'; // 16:9 or 4:3
  quality: number; // 0.1 - 1.0
  scale: number;
}

export interface ImageConvertOptions {
  targetFormat: 'jpeg' | 'png' | 'webp';
  quality: number;
  backgroundColor: string; // For transparent PNG to JPEG (default #ffffff)
  maxWidthOrHeight?: number;
}

export interface ImagesToPdfOptions {
  pageSize: 'a4' | 'letter' | 'fit_image';
  orientation: 'portrait' | 'landscape' | 'auto';
  margin: number;
}

export interface ConvertedPageImage {
  pageNumber: number;
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  filename: string;
}

export interface ConversionResult {
  blob?: Blob;
  filename: string;
  mimeType: string;
  pageImages?: ConvertedPageImage[];
  totalPages?: number;
  notes?: string;
  downloadUrl?: string;
}
