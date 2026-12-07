import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage, PDFImage } from 'pdf-lib';
import { ConversionResult } from '../../types/converter';

const EMU_PER_PT = 12700;

/**
 * Sanitize text for WinAnsi encoding used by pdf-lib StandardFonts
 * so unexpected Unicode symbols never throw during PDF generation.
 */
function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF\n\r\t]/g, ' ');
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = sanitizeWinAnsi(text).replace(/\r/g, '');
  const paragraphs = safe.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let currentLine = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${currentLine} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        currentLine = candidate;
      } else {
        lines.push(currentLine);
        currentLine = words[i];
      }
    }
    lines.push(currentLine);
  }

  return lines;
}

function parseHexColor(hex: string | null | undefined): { r: number; g: number; b: number } | null {
  if (!hex || !/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  return {
    r: parseInt(hex.slice(0, 2), 16) / 255,
    g: parseInt(hex.slice(2, 4), 16) / 255,
    b: parseInt(hex.slice(4, 6), 16) / 255,
  };
}

async function embedZipImage(
  pdfDoc: PDFDocument,
  zip: JSZip,
  imagePath: string
): Promise<PDFImage | null> {
  const entry = zip.file(imagePath);
  if (!entry) return null;

  const bytes = await entry.async('uint8array');
  const lower = imagePath.toLowerCase();

  try {
    if (lower.endsWith('.png')) {
      return await pdfDoc.embedPng(bytes);
    }
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
      return await pdfDoc.embedJpg(bytes);
    }

    // Fallback: convert WebP/GIF/BMP via browser canvas to PNG
    const blob = new Blob([bytes.slice().buffer]);
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Unsupported image format'));
        el.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1;
      canvas.height = img.naturalHeight || 1;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0);
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png')
      );
      if (!pngBlob) return null;
      return await pdfDoc.embedPng(new Uint8Array(await pngBlob.arrayBuffer()));
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

function resolveRelTarget(baseDir: string, target: string): string {
  const cleaned = target.replace(/\\/g, '/');
  if (cleaned.startsWith('/')) return cleaned.slice(1);
  const parts = `${baseDir}/${cleaned}`.split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') resolved.pop();
    else resolved.push(part);
  }
  return resolved.join('/');
}

async function parseRels(zip: JSZip, relsPath: string, baseDir: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const file = zip.file(relsPath);
  if (!file) return map;
  const xml = await file.async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const rels = Array.from(doc.getElementsByTagName('Relationship'));
  for (const rel of rels) {
    const id = rel.getAttribute('Id');
    const target = rel.getAttribute('Target');
    if (id && target) {
      map.set(id, resolveRelTarget(baseDir, target));
    }
  }
  return map;
}

/**
 * Converts a PowerPoint (.pptx) file into a PDF document 100% client-side.
 */
export async function convertPptxToPdf(
  file: File,
  onProgress?: (progress: number) => void
): Promise<ConversionResult> {
  if (onProgress) onProgress(8);
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Determine slide size from ppt/presentation.xml
  let slideWidthPt = 960;
  let slideHeightPt = 540;
  const presEntry = zip.file('ppt/presentation.xml');
  if (presEntry) {
    const presXml = await presEntry.async('string');
    const presDoc = new DOMParser().parseFromString(presXml, 'application/xml');
    const sldSz = presDoc.getElementsByTagName('p:sldSz')[0];
    if (sldSz) {
      const cx = Number(sldSz.getAttribute('cx'));
      const cy = Number(sldSz.getAttribute('cy'));
      if (cx > 0 && cy > 0) {
        slideWidthPt = cx / EMU_PER_PT;
        slideHeightPt = cy / EMU_PER_PT;
      }
    }
  }

  // Discover slides in numeric order
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return numA - numB;
    });

  if (slidePaths.length === 0) {
    throw new Error('No slides were found inside this PowerPoint (.pptx) file.');
  }

  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i];
    const slideName = slidePath.split('/').pop()!;
    const relsPath = `ppt/slides/_rels/${slideName}.rels`;
    const rels = await parseRels(zip, relsPath, 'ppt/slides');

    const slideXml = await zip.file(slidePath)!.async('string');
    const slideDoc = new DOMParser().parseFromString(slideXml, 'application/xml');

    const page = pdfDoc.addPage([slideWidthPt, slideHeightPt]);
    // White slide background
    page.drawRectangle({
      x: 0,
      y: 0,
      width: slideWidthPt,
      height: slideHeightPt,
      color: rgb(1, 1, 1),
    });

    // Draw pictures (p:pic)
    const pics = Array.from(slideDoc.getElementsByTagName('p:pic'));
    for (const pic of pics) {
      const blip = pic.getElementsByTagName('a:blip')[0];
      const rId = blip?.getAttribute('r:embed');
      const off = pic.getElementsByTagName('a:off')[0];
      const ext = pic.getElementsByTagName('a:ext')[0];
      if (!rId || !off || !ext) continue;

      const mediaPath = rels.get(rId);
      if (!mediaPath) continue;

      const embedded = await embedZipImage(pdfDoc, zip, mediaPath);
      if (!embedded) continue;

      const x = Number(off.getAttribute('x') || 0) / EMU_PER_PT;
      const yTop = Number(off.getAttribute('y') || 0) / EMU_PER_PT;
      const w = Number(ext.getAttribute('cx') || 0) / EMU_PER_PT;
      const h = Number(ext.getAttribute('cy') || 0) / EMU_PER_PT;
      if (w <= 0 || h <= 0) continue;

      page.drawImage(embedded, {
        x,
        y: slideHeightPt - yTop - h,
        width: w,
        height: h,
      });
    }

    // Draw text shapes (p:sp)
    const shapes = Array.from(slideDoc.getElementsByTagName('p:sp'));
    let fallbackY = slideHeightPt - 54;

    for (const sp of shapes) {
      const spPr = sp.getElementsByTagName('p:spPr')[0];
      const off = spPr?.getElementsByTagName('a:off')[0];
      const ext = spPr?.getElementsByTagName('a:ext')[0];

      const hasBox = Boolean(off && ext && Number(ext.getAttribute('cx')) > 0);
      const boxX = hasBox ? Number(off!.getAttribute('x') || 0) / EMU_PER_PT : 48;
      const boxYTop = hasBox ? Number(off!.getAttribute('y') || 0) / EMU_PER_PT : 48;
      const boxW = hasBox ? Number(ext!.getAttribute('cx') || 0) / EMU_PER_PT : slideWidthPt - 96;
      const boxH = hasBox ? Number(ext!.getAttribute('cy') || 0) / EMU_PER_PT : slideHeightPt - 96;

      // Optional solid shape background fill
      const solidFill = spPr?.getElementsByTagName('a:solidFill')[0];
      const bgHex = solidFill?.getElementsByTagName('a:srgbClr')[0]?.getAttribute('val');
      const bgRgb = parseHexColor(bgHex);
      if (hasBox && bgRgb) {
        page.drawRectangle({
          x: boxX,
          y: slideHeightPt - boxYTop - boxH,
          width: boxW,
          height: boxH,
          color: rgb(bgRgb.r, bgRgb.g, bgRgb.b),
        });
      }

      const paragraphs = Array.from(sp.getElementsByTagName('a:p'));
      let cursorY = hasBox ? slideHeightPt - boxYTop - 16 : fallbackY;

      for (const p of paragraphs) {
        const runs = Array.from(p.getElementsByTagName('a:r'));
        const text = runs
          .map((r) =>
            Array.from(r.getElementsByTagName('a:t'))
              .map((t) => t.textContent || '')
              .join('')
          )
          .join('');

        if (!text.trim()) {
          cursorY -= 10;
          continue;
        }

        const firstRPr = runs[0]?.getElementsByTagName('a:rPr')[0];
        const szAttr = firstRPr?.getAttribute('sz');
        const fontSize = szAttr ? Math.max(8, Math.min(48, Number(szAttr) / 100)) : 14;
        const isBold = firstRPr?.getAttribute('b') === '1' || fontSize >= 22;
        const font = isBold ? fontBold : fontRegular;

        const textHex = firstRPr
          ?.getElementsByTagName('a:solidFill')[0]
          ?.getElementsByTagName('a:srgbClr')[0]
          ?.getAttribute('val');
        const textRgb = parseHexColor(textHex) || { r: 0.1, g: 0.1, b: 0.1 };

        const wrapped = wrapText(text, font, fontSize, Math.max(80, boxW - 12));
        for (const line of wrapped) {
          if (cursorY < 20) break;
          if (line) {
            page.drawText(line, {
              x: boxX + 6,
              y: cursorY,
              size: fontSize,
              font,
              color: rgb(textRgb.r, textRgb.g, textRgb.b),
            });
          }
          cursorY -= fontSize * 1.28;
        }
        cursorY -= 4;
      }

      if (!hasBox) {
        fallbackY = cursorY - 8;
      }
    }

    if (onProgress) {
      onProgress(10 + Math.round(((i + 1) / slidePaths.length) * 85));
    }
  }

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes.slice().buffer], { type: 'application/pdf' });
  const baseName = file.name.replace(/\.[^/.]+$/, '');

  if (onProgress) onProgress(100);
  return {
    blob,
    filename: `${baseName}.pdf`,
    mimeType: 'application/pdf',
    totalPages: slidePaths.length,
    notes: `Converted ${slidePaths.length} PowerPoint slide${slidePaths.length === 1 ? '' : 's'} into PDF locally.`,
  };
}

/**
 * Converts a Word (.docx) file into an A4 PDF document 100% client-side.
 */
export async function convertDocxToPdf(
  file: File,
  onProgress?: (progress: number) => void
): Promise<ConversionResult> {
  if (onProgress) onProgress(10);
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Could not read word/document.xml. Please upload a valid .docx file.');
  }

  const rels = await parseRels(zip, 'word/_rels/document.xml.rels', 'word');
  const docXml = await docEntry.async('string');
  const xmlDoc = new DOMParser().parseFromString(docXml, 'application/xml');

  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const PAGE_W = 595.28; // A4
  const PAGE_H = 841.89;
  const MARGIN = 54;
  const CONTENT_W = PAGE_W - MARGIN * 2;

  let page: PDFPage = pdfDoc.addPage([PAGE_W, PAGE_H]);
  let cursorY = PAGE_H - MARGIN;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < MARGIN) {
      page = pdfDoc.addPage([PAGE_W, PAGE_H]);
      cursorY = PAGE_H - MARGIN;
    }
  };

  const body = xmlDoc.getElementsByTagName('w:body')[0];
  const children = body ? Array.from(body.childNodes).filter((n) => n.nodeType === 1) as Element[] : [];

  for (let idx = 0; idx < children.length; idx++) {
    const el = children[idx];
    const tag = el.tagName;

    if (tag === 'w:p') {
      // Check for embedded images inside paragraph
      const blips = Array.from(el.getElementsByTagName('a:blip'));
      for (const blip of blips) {
        const rId = blip.getAttribute('r:embed');
        if (!rId) continue;
        const mediaPath = rels.get(rId);
        if (!mediaPath) continue;
        const img = await embedZipImage(pdfDoc, zip, mediaPath);
        if (!img) continue;

        const scale = Math.min(1, CONTENT_W / img.width, 320 / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        ensureSpace(drawH + 12);
        page.drawImage(img, {
          x: MARGIN,
          y: cursorY - drawH,
          width: drawW,
          height: drawH,
        });
        cursorY -= drawH + 12;
      }

      const pStyle = el.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val') || '';
      const isBullet = el.getElementsByTagName('w:numPr').length > 0;
      const runs = Array.from(el.getElementsByTagName('w:r'));
      const rawText = runs
        .map((r) =>
          Array.from(r.getElementsByTagName('w:t'))
            .map((t) => t.textContent || '')
            .join('')
        )
        .join('');

      if (!rawText.trim()) {
        cursorY -= 8;
        continue;
      }

      let fontSize = 11;
      let font = fontRegular;
      let extraTop = 0;

      if (/Title/i.test(pStyle)) {
        fontSize = 20;
        font = fontBold;
        extraTop = 8;
      } else if (/Heading1/i.test(pStyle)) {
        fontSize = 16;
        font = fontBold;
        extraTop = 8;
      } else if (/Heading2/i.test(pStyle)) {
        fontSize = 13.5;
        font = fontBold;
        extraTop = 6;
      } else if (/Heading3/i.test(pStyle)) {
        fontSize = 12;
        font = fontBold;
        extraTop = 4;
      } else if (runs.some((r) => r.getElementsByTagName('w:b').length > 0) && rawText.length < 100) {
        font = fontBold;
      }

      cursorY -= extraTop;
      const displayText = isBullet ? `* ${rawText}` : rawText;
      const indent = isBullet ? 14 : 0;
      const lines = wrapText(displayText, font, fontSize, CONTENT_W - indent);
      const lineHeight = fontSize * 1.4;

      for (const line of lines) {
        ensureSpace(lineHeight);
        if (line) {
          page.drawText(line, {
            x: MARGIN + indent,
            y: cursorY - fontSize,
            size: fontSize,
            font,
            color: rgb(0.1, 0.1, 0.1),
          });
        }
        cursorY -= lineHeight;
      }
      cursorY -= 5;
    } else if (tag === 'w:tbl') {
      const rows = Array.from(el.getElementsByTagName('w:tr'));
      for (const row of rows) {
        const cells = Array.from(row.getElementsByTagName('w:tc'));
        const rowText = cells
          .map((cell) =>
            Array.from(cell.getElementsByTagName('w:t'))
              .map((t) => t.textContent || '')
              .join('')
              .trim()
          )
          .filter(Boolean)
          .join('  |  ');

        if (!rowText) continue;
        const lines = wrapText(rowText, fontRegular, 10, CONTENT_W - 12);
        const boxHeight = lines.length * 14 + 10;
        ensureSpace(boxHeight + 4);

        page.drawRectangle({
          x: MARGIN,
          y: cursorY - boxHeight,
          width: CONTENT_W,
          height: boxHeight,
          borderColor: rgb(0.82, 0.8, 0.77),
          borderWidth: 0.6,
          color: rgb(0.98, 0.97, 0.96),
        });

        let ty = cursorY - 14;
        for (const line of lines) {
          page.drawText(line, {
            x: MARGIN + 6,
            y: ty,
            size: 10,
            font: fontRegular,
            color: rgb(0.15, 0.15, 0.15),
          });
          ty -= 14;
        }
        cursorY -= boxHeight + 2;
      }
      cursorY -= 8;
    }

    if (onProgress && children.length > 0) {
      onProgress(15 + Math.round(((idx + 1) / children.length) * 80));
    }
  }

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes.slice().buffer], { type: 'application/pdf' });
  const baseName = file.name.replace(/\.[^/.]+$/, '');
  const totalPages = pdfDoc.getPageCount();

  if (onProgress) onProgress(100);
  return {
    blob,
    filename: `${baseName}.pdf`,
    mimeType: 'application/pdf',
    totalPages,
    notes: `Converted Word document into ${totalPages} PDF page${totalPages === 1 ? '' : 's'} locally.`,
  };
}
