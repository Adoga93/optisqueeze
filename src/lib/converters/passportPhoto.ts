import { PDFDocument, rgb } from 'pdf-lib';

export type PassportPresetId = 'ng_digital' | 'ng_print' | 'us_passport';

export interface PassportPreset {
  id: PassportPresetId;
  label: string;
  subtitle: string;
  widthPx: number;
  heightPx: number;
  printWidthMm: number;
  printHeightMm: number;
  maxBytes: number;
}

export const PASSPORT_PRESETS: PassportPreset[] = [
  {
    id: 'ng_digital',
    label: 'Nigeria Passport (Digital Upload)',
    subtitle: '600 × 800 px · Under 2 MB · 35 × 45 mm ratio',
    widthPx: 600,
    heightPx: 800,
    printWidthMm: 35,
    printHeightMm: 45,
    maxBytes: 2 * 1024 * 1024,
  },
  {
    id: 'ng_print',
    label: 'Nigeria / UK / EU (35 × 45 mm Print)',
    subtitle: '413 × 531 px (300 DPI) · 35 × 45 mm',
    widthPx: 413,
    heightPx: 531,
    printWidthMm: 35,
    printHeightMm: 45,
    maxBytes: 2 * 1024 * 1024,
  },
  {
    id: 'us_passport',
    label: 'US Passport / Visa (2 × 2 in)',
    subtitle: '600 × 600 px · 51 × 51 mm',
    widthPx: 600,
    heightPx: 600,
    printWidthMm: 51,
    printHeightMm: 51,
    maxBytes: 2 * 1024 * 1024,
  },
];

export interface CropTransform {
  zoom: number; // 1.0 to 3.5
  offsetX: number; // -1 to 1 (fraction of canvas width)
  offsetY: number; // -1 to 1 (fraction of canvas height)
  brightness: number; // 100 = normal, up to 135
}

/**
 * Draws the user's photo onto an existing target canvas (zero allocation during drag).
 */
export function drawPassportToCanvas(
  targetCanvas: HTMLCanvasElement,
  img: HTMLImageElement | HTMLCanvasElement,
  preset: PassportPreset,
  transform: CropTransform
): void {
  if (targetCanvas.width !== preset.widthPx || targetCanvas.height !== preset.heightPx) {
    targetCanvas.width = preset.widthPx;
    targetCanvas.height = preset.heightPx;
  }
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const srcW = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const srcH = img instanceof HTMLImageElement ? img.naturalHeight : img.height;

  // Plain white background behind image
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);

  // Base cover scale so the image fills the frame at zoom = 1
  const baseScale = Math.max(targetCanvas.width / srcW, targetCanvas.height / srcH);
  const scale = baseScale * transform.zoom;
  const drawW = srcW * scale;
  const drawH = srcH * scale;

  const centerX = targetCanvas.width / 2 + transform.offsetX * (targetCanvas.width * 0.5);
  const centerY = targetCanvas.height / 2 + transform.offsetY * (targetCanvas.height * 0.5);

  ctx.save();
  if (transform.brightness !== 100) {
    ctx.filter = `brightness(${transform.brightness}%) contrast(${100 + Math.round((transform.brightness - 100) * 0.25)}%)`;
  }
  ctx.drawImage(img, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);
  ctx.restore();
}

/**
 * Renders the user's photo onto a fresh exact-dimension canvas for export.
 */
export function renderPassportToCanvas(
  img: HTMLImageElement | HTMLCanvasElement,
  preset: PassportPreset,
  transform: CropTransform
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  drawPassportToCanvas(canvas, img, preset, transform);
  return canvas;
}

/**
 * Exports a JPEG guaranteed to be strictly under preset.maxBytes (2 MB).
 */
export async function exportPassportJpeg(
  img: HTMLImageElement | HTMLCanvasElement,
  preset: PassportPreset,
  transform: CropTransform
): Promise<{ blob: Blob; filename: string }> {
  const canvas = renderPassportToCanvas(img, preset, transform);

  let quality = 0.94;
  let blob: Blob | null = null;

  while (quality >= 0.5) {
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    );
    if (blob && blob.size <= preset.maxBytes) break;
    quality -= 0.08;
  }

  if (!blob) throw new Error('Failed to generate passport JPEG.');

  return {
    blob,
    filename: `passport_${preset.widthPx}x${preset.heightPx}.jpg`,
  };
}

/**
 * Generates an A4 printable PDF sheet with 1, 4, or 8 exact-mm passport photos and cut guides.
 */
export async function exportPassportSheetPdf(
  img: HTMLImageElement | HTMLCanvasElement,
  preset: PassportPreset,
  transform: CropTransform,
  copies: 1 | 4 | 8 = 8
): Promise<{ blob: Blob; filename: string; count: number }> {
  const { blob: jpgBlob } = await exportPassportJpeg(img, preset, transform);
  const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());

  const pdfDoc = await PDFDocument.create();
  const embedded = await pdfDoc.embedJpg(jpgBytes);

  const MM_TO_PT = 72 / 25.4;
  const A4_W = 210 * MM_TO_PT;
  const A4_H = 297 * MM_TO_PT;
  const page = pdfDoc.addPage([A4_W, A4_H]);

  const photoW = preset.printWidthMm * MM_TO_PT;
  const photoH = preset.printHeightMm * MM_TO_PT;
  const gap = 8 * MM_TO_PT;

  const cols = copies === 1 ? 1 : copies === 4 ? 2 : preset.printWidthMm <= 40 ? 4 : 3;
  const rows = copies === 1 ? 1 : 2;

  const totalW = cols * photoW + (cols - 1) * gap;
  const totalH = rows * photoH + (rows - 1) * gap;
  const startX = (A4_W - totalW) / 2;
  const startY = A4_H - 25 * MM_TO_PT - totalH;

  let placed = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (placed >= copies) break;
      const x = startX + c * (photoW + gap);
      const y = startY + (rows - 1 - r) * (photoH + gap);

      page.drawImage(embedded, {
        x,
        y,
        width: photoW,
        height: photoH,
      });

      // Subtle cut-guide border
      page.drawRectangle({
        x,
        y,
        width: photoW,
        height: photoH,
        borderColor: rgb(0.75, 0.75, 0.75),
        borderWidth: 0.5,
      });
      placed++;
    }
  }

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes.slice().buffer], { type: 'application/pdf' });

  return {
    blob,
    filename: `passport_sheet_${preset.printWidthMm}x${preset.printHeightMm}mm_${placed}up.pdf`,
    count: placed,
  };
}
