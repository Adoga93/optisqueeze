import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import JSZip from 'jszip';
import {
  PdfToImagesOptions,
  PdfToPptOptions,
  ConvertedPageImage,
  ConversionResult,
} from '../../types/converter';

// Configure PDF.js worker using Vite asset URL
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

/**
 * Converts a PDF into an array of rendered page images (PNG, JPEG, or WebP)
 */
export async function convertPdfToImages(
  file: File,
  options: PdfToImagesOptions,
  onProgress?: (percent: number) => void
): Promise<ConvertedPageImage[]> {
  onProgress?.(5);
  const arrayBuffer = await file.arrayBuffer();
  onProgress?.(15);

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    cMapUrl: 'https://unpkg.com/pdfjs-dist@6.4.299/cmaps/',
    cMapPacked: true,
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;
  const pageImages: ConvertedPageImage[] = [];

  const mimeType =
    options.format === 'png'
      ? 'image/png'
      : options.format === 'webp'
      ? 'image/webp'
      : 'image/jpeg';
  const ext = options.format === 'jpeg' ? 'jpg' : options.format;

  const baseName = file.name.replace(/\.[^/.]+$/, '');

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: options.scale || 1.5 });

    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d', { alpha: options.format === 'png' });
    if (!ctx) throw new Error('Could not get 2D canvas context');

    // Solid white background for JPEG
    if (options.format === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    const renderContext = {
      canvasContext: ctx,
      viewport,
    };

    // Cast renderContext as unknown as Parameters<typeof page.render>[0] for pdfjs-dist strict typing
    await page.render(renderContext as unknown as Parameters<typeof page.render>[0]).promise;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error(`Failed to export page ${pageNum} to ${options.format}`));
        },
        mimeType,
        options.quality || 0.92
      );
    });

    const dataUrl = canvas.toDataURL(mimeType, options.quality || 0.92);

    pageImages.push({
      pageNumber: pageNum,
      blob,
      dataUrl,
      width: canvas.width,
      height: canvas.height,
      filename: `${baseName}_page_${String(pageNum).padStart(2, '0')}.${ext}`,
    });

    const progress = 15 + Math.round((pageNum / numPages) * 80);
    onProgress?.(progress);
  }

  onProgress?.(100);
  return pageImages;
}

/**
 * Converts a PDF into a valid multi-slide Microsoft PowerPoint (.pptx) presentation deck
 */
export async function convertPdfToPptx(
  file: File,
  options: PdfToPptOptions,
  onProgress?: (percent: number) => void
): Promise<ConversionResult> {
  onProgress?.(5);

  // Render pages as high quality PNG/JPEG images
  const images = await convertPdfToImages(
    file,
    {
      format: 'png',
      quality: options.quality || 0.92,
      scale: options.scale || 1.8,
    },
    (p) => onProgress?.(Math.round(p * 0.7))
  );

  onProgress?.(72);

  const zip = new JSZip();
  const numSlides = images.length;

  // Slide dimension in EMUs (1 inch = 914400 EMUs)
  // Widescreen 16:9 = 12192000 x 6858000 EMUs (13.33 x 7.5 inches)
  const isWidescreen = options.slideLayout !== 'standard';
  const slideWidthEMU = isWidescreen ? 12192000 : 9144000;
  const slideHeightEMU = 6858000;

  // 1. [Content_Types].xml
  let contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>`;

  for (let i = 1; i <= numSlides; i++) {
    contentTypesXml += `
  <Override PartName="/ppt/slides/slide${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`;
  }
  contentTypesXml += `\n</Types>`;
  zip.file('[Content_Types].xml', contentTypesXml);

  // 2. _rels/.rels
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
  );

  // 3. ppt/presentation.xml
  let sldIdLst = '';
  for (let i = 1; i <= numSlides; i++) {
    sldIdLst += `<p:sldId id="${255 + i}" r:id="rId${i}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>`;
  }

  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldMasterIdLst/>
  <p:sldIdLst>${sldIdLst}</p:sldIdLst>
  <p:sldSz cx="${slideWidthEMU}" cy="${slideHeightEMU}" type="${isWidescreen ? 'screen16x9' : 'screen4x3'}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
  );

  // 4. ppt/_rels/presentation.xml.rels
  let presRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`;
  for (let i = 1; i <= numSlides; i++) {
    presRelsXml += `\n  <Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i}.xml"/>`;
  }
  presRelsXml += `\n</Relationships>`;
  zip.file('ppt/_rels/presentation.xml.rels', presRelsXml);

  onProgress?.(80);

  // 5. Slides & Media
  for (let i = 0; i < numSlides; i++) {
    const slideIndex = i + 1;
    const imgItem = images[i];
    const imageArrayBuffer = await imgItem.blob.arrayBuffer();

    // Store image in ppt/media/image{i}.png
    zip.file(`ppt/media/image${slideIndex}.png`, imageArrayBuffer);

    // Calculate aspect ratio fitting for image in slide
    const imgAspect = imgItem.width / imgItem.height;
    const slideAspect = slideWidthEMU / slideHeightEMU;

    let targetW = slideWidthEMU;
    let targetH = slideHeightEMU;
    let offX = 0;
    let offY = 0;

    if (imgAspect > slideAspect) {
      targetW = slideWidthEMU;
      targetH = Math.round(slideWidthEMU / imgAspect);
      offY = Math.round((slideHeightEMU - targetH) / 2);
    } else {
      targetH = slideHeightEMU;
      targetW = Math.round(slideHeightEMU * imgAspect);
      offX = Math.round((slideWidthEMU - targetW) / 2);
    }

    // ppt/slides/_rels/slide{i}.xml.rels
    zip.file(
      `ppt/slides/_rels/slide${slideIndex}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${slideIndex}.png"/>
</Relationships>`
    );

    // ppt/slides/slide{i}.xml
    zip.file(
      `ppt/slides/slide${slideIndex}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr>
        <p:cNvPr id="1" name=""/>
        <p:cNvGrpSpPr/>
        <p:nvPr/>
      </p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:pic>
        <p:nvPicPr>
          <p:cNvPr id="${slideIndex + 1}" name="PDF Page ${slideIndex}"/>
          <p:cNvPicPr/>
          <p:nvPr/>
        </p:nvPicPr>
        <p:blipFill>
          <a:blip r:embed="rId1"/>
          <a:stretch>
            <a:fillRect/>
          </a:stretch>
        </p:blipFill>
        <p:spPr>
          <a:xfrm>
            <a:off x="${offX}" y="${offY}"/>
            <a:ext cx="${targetW}" cy="${targetH}"/>
          </a:xfrm>
          <a:prstGeom prst="rect">
            <a:avLst/>
          </a:prstGeom>
        </p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
</p:sld>`
    );
  }

  onProgress?.(90);

  // Generate valid .pptx binary with deflate compression
  const pptxBlob = await zip.generateAsync(
    {
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      compression: 'DEFLATE',
      compressionOptions: { level: 7 },
    },
    (meta) => {
      onProgress?.(90 + Math.round(meta.percent * 0.1));
    }
  );

  const baseName = file.name.replace(/\.[^/.]+$/, '');
  const filename = `${baseName}_converted.pptx`;

  onProgress?.(100);

  return {
    blob: pptxBlob,
    filename,
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    totalPages: numSlides,
    pageImages: images,
    notes: `Converted ${numSlides} PDF page(s) into high-resolution presentation slides`,
  };
}

/**
 * Extracts text from PDF and packages into a formatted Word (.docx) document
 */
export async function convertPdfToDocx(
  file: File,
  onProgress?: (percent: number) => void
): Promise<ConversionResult> {
  onProgress?.(10);
  const arrayBuffer = await file.arrayBuffer();
  onProgress?.(25);

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;
  const pageTexts: string[][] = [];

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item: any) => ('str' in item ? item.str : ''))
      .filter((s: string) => s.trim().length > 0);
    pageTexts.push(strings);

    onProgress?.(25 + Math.round((pageNum / numPages) * 50));
  }

  onProgress?.(80);

  const zip = new JSZip();

  // Build minimal valid DOCX with extracted paragraphs
  let bodyParagraphs = '';
  pageTexts.forEach((lines, pageIdx) => {
    bodyParagraphs += `<w:p><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t>Page ${pageIdx + 1}</w:t></w:r></w:p>`;
    lines.forEach((line) => {
      const escaped = line
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      bodyParagraphs += `<w:p><w:r><w:t>${escaped}</w:t></w:r></w:p>`;
    });
    if (pageIdx < numPages - 1) {
      bodyParagraphs += `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
    }
  });

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyParagraphs}</w:body>
</w:document>`
  );

  const docxBlob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    compression: 'DEFLATE',
  });

  const baseName = file.name.replace(/\.[^/.]+$/, '');
  const filename = `${baseName}_converted.docx`;

  onProgress?.(100);

  return {
    blob: docxBlob,
    filename,
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    totalPages: numPages,
    notes: `Extracted text from ${numPages} page(s) into editable Microsoft Word (.docx)`,
  };
}
