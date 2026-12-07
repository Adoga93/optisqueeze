import JSZip from 'jszip';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

/**
 * Creates a genuine, valid PowerPoint (.pptx) file containing embedded media images
 */
export async function createSamplePptx(): Promise<File> {
  const zip = new JSZip();

  // Draw a high-resolution 2000x1200 textured sample image for slide media
  const canvas = document.createElement('canvas');
  canvas.width = 2000;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d')!;

  // Rich gradient background with geometric tech shapes and text
  const grad = ctx.createLinearGradient(0, 0, 2000, 1200);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e293b');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2000, 1200);

  // Decorative high-res geometric rings & grid pattern
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 20; i++) {
    ctx.beginPath();
    ctx.arc(1000 + i * 20, 600, 100 + i * 45, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Draw text
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText('Q4 Executive Review & Engineering Roadmap', 120, 240);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '36px sans-serif';
  ctx.fillText('Confidential · High-Resolution Architecture Diagrams Embedded', 120, 320);

  // Add random high-frequency noise/squares to simulate photo data size
  for (let x = 120; x < 1880; x += 30) {
    for (let y = 450; y < 1100; y += 30) {
      ctx.fillStyle = `rgba(${Math.floor(Math.random() * 255)}, ${Math.floor(
        Math.random() * 255
      )}, 240, 0.35)`;
      ctx.fillRect(x, y, 24, 24);
    }
  }

  const imageBlob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/png')
  );
  const imageBuffer = await imageBlob.arrayBuffer();

  // Minimal valid OpenXML PPTX structure
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldIdLst>
    <p:sldId id="256" r:id="rId1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>
  </p:sldIdLst>
</p:presentation>`
  );

  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/slides/slide1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
    </p:spTree>
  </p:cSld>
</p:sld>`
  );

  zip.file(
    'ppt/slides/_rels/slide1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
</Relationships>`
  );

  // Add the high-res image into ppt/media/
  zip.file('ppt/media/image1.png', imageBuffer);
  // Add redundant preview thumbnail docProps
  zip.file('docProps/thumbnail.jpeg', imageBuffer);

  const pptxBlob = await zip.generateAsync({ type: 'blob' });
  return new File([pptxBlob], 'Company_Roadmap_2026.pptx', {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

/**
 * Creates a valid multi-page PDF document with vector shapes and metadata
 */
export async function createSamplePdf(): Promise<File> {
  const pdfDoc = await PDFDocument.create();

  // Set initial verbose metadata
  pdfDoc.setTitle('Annual Financial & Engineering Architecture Report');
  pdfDoc.setAuthor('Enterprise Analytics System v8.4.1');
  pdfDoc.setSubject('Uncompressed Corporate Distribution Package with Embeds');
  pdfDoc.setKeywords(['Fiscal', 'Projections', 'Architecture', 'Quarterly']);
  pdfDoc.setProducer('Adobe Acrobat Pro Extended PDF Distiller v24.1.2');
  pdfDoc.setCreator('Microsoft Word / InDesign CC Export Pipeline');

  const helvetica = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const helveticaRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Page 1
  const page1 = pdfDoc.addPage([595.28, 841.89]); // A4
  page1.drawRectangle({
    x: 40,
    y: 720,
    width: 515,
    height: 80,
    color: rgb(0.08, 0.12, 0.2),
  });
  page1.drawText('Global Infrastructure & Performance Report', {
    x: 60,
    y: 755,
    size: 18,
    font: helvetica,
    color: rgb(1, 1, 1),
  });
  page1.drawText('Quarterly Multi-Region Capacity & Latency Audit', {
    x: 60,
    y: 735,
    size: 11,
    font: helveticaRegular,
    color: rgb(0.7, 0.8, 0.95),
  });

  // Draw simulated table rows
  for (let i = 0; i < 12; i++) {
    const y = 680 - i * 36;
    page1.drawRectangle({
      x: 40,
      y: y - 10,
      width: 515,
      height: 30,
      color: i % 2 === 0 ? rgb(0.96, 0.97, 0.98) : rgb(1, 1, 1),
    });
    page1.drawText(`Cluster US-WEST-${i + 1} Enterprise Storage Node`, {
      x: 55,
      y: y,
      size: 10,
      font: helveticaRegular,
      color: rgb(0.2, 0.25, 0.3),
    });
    page1.drawText(`${(98.4 + (i % 3) * 0.5).toFixed(2)}% Nominal`, {
      x: 350,
      y: y,
      size: 10,
      font: helvetica,
      color: rgb(0.1, 0.6, 0.3),
    });
    page1.drawText(`$${(14200 + i * 850).toLocaleString()}`, {
      x: 470,
      y: y,
      size: 10,
      font: helvetica,
      color: rgb(0.15, 0.2, 0.25),
    });
  }

  // Page 2
  const page2 = pdfDoc.addPage([595.28, 841.89]);
  page2.drawText('Appendix B: Data Lake Partition Matrices', {
    x: 50,
    y: 780,
    size: 16,
    font: helvetica,
    color: rgb(0.1, 0.15, 0.2),
  });
  for (let r = 0; r < 20; r++) {
    page2.drawText(
      `Index [0x${(r * 4096).toString(16).toUpperCase()}] Sector validation stream checksum: 8f9b20e176ac44a9`,
      {
        x: 50,
        y: 740 - r * 28,
        size: 9,
        font: helveticaRegular,
        color: rgb(0.3, 0.35, 0.4),
      }
    );
  }

  const pdfBytes = await pdfDoc.save({ useObjectStreams: false });
  return new File([pdfBytes as unknown as BlobPart], 'Infrastructure_Capacity_Audit.pdf', {
    type: 'application/pdf',
  });
}

/**
 * Creates a high-resolution 2560x1440 uncompressed PNG image
 */
export async function createSampleImage(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 2560;
  canvas.height = 1440;
  const ctx = canvas.getContext('2d')!;

  // Dynamic landscape sunset gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 1440);
  grad.addColorStop(0, '#020617');
  grad.addColorStop(0.3, '#1e1b4b');
  grad.addColorStop(0.6, '#431407');
  grad.addColorStop(0.8, '#7c2d12');
  grad.addColorStop(1, '#ca8a04');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2560, 1440);

  // Draw glowing sun
  const sunGrad = ctx.createRadialGradient(1280, 850, 20, 1280, 850, 400);
  sunGrad.addColorStop(0, '#fffbeb');
  sunGrad.addColorStop(0.3, '#fef08a');
  sunGrad.addColorStop(0.7, 'rgba(234, 88, 12, 0.4)');
  sunGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(1280, 850, 400, 0, Math.PI * 2);
  ctx.fill();

  // Mountain ridges
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(0, 1440);
  ctx.lineTo(0, 950);
  for (let x = 0; x <= 2560; x += 80) {
    const y = 900 + Math.sin(x * 0.005) * 120 + Math.cos(x * 0.02) * 45;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(2560, 1440);
  ctx.closePath();
  ctx.fill();

  // Dense high-frequency stars to simulate high resolution photo weight
  for (let i = 0; i < 600; i++) {
    const sx = Math.random() * 2560;
    const sy = Math.random() * 700;
    const rad = Math.random() * 2.5;
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.random() * 0.9})`;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/png')
  );
  return new File([blob], 'RAW_Landscape_Panorama_4K.png', { type: 'image/png' });
}

/**
 * Creates a valid Word (.docx) file containing embedded image media
 */
export async function createSampleDocx(): Promise<File> {
  const zip = new JSZip();

  // Create an embedded chart graphic
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 900;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 1600, 900);

  // Bar chart
  ctx.fillStyle = '#0284c7';
  const bars = [340, 520, 480, 690, 780, 850, 920, 1150];
  bars.forEach((val, idx) => {
    ctx.fillRect(150 + idx * 170, 800 - val / 2, 100, val / 2);
  });

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('Quarterly Data Growth Metrics (TB/Month)', 150, 100);

  const imgBlob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/png')
  );
  const imgBuffer = await imgBlob.arrayBuffer();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="png" ContentType="image/png"/>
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
  <w:body>
    <w:p><w:r><w:t>Project Specification & High-Throughput Cluster Architecture</w:t></w:r></w:p>
  </w:body>
</w:document>`
  );

  zip.file('word/media/image1.png', imgBuffer);

  const docxBlob = await zip.generateAsync({ type: 'blob' });
  return new File([docxBlob], 'Technical_Architecture_Spec.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

/**
 * Creates a valid short sample video (WebM)
 */
export async function createSampleVideo(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm',
    videoBitsPerSecond: 2500000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  recorder.start();

  // Draw 2.5 seconds of animated frames
  let frame = 0;
  const totalFrames = 75; // 2.5 seconds at 30fps

  await new Promise<void>((resolve) => {
    const timer = setInterval(() => {
      frame++;
      // Background
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, 1280, 720);

      // Rotating shape
      ctx.save();
      ctx.translate(640, 360);
      ctx.rotate((frame * 0.08));

      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(-120, -120, 240, 240);

      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.arc(0, 0, 90, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Text counter
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Motion Test Frame ${frame} / ${totalFrames}`, 640, 580);
      ctx.font = '24px sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('High Bitrate 1080p Video Source', 640, 630);

      if (frame >= totalFrames) {
        clearInterval(timer);
        recorder.stop();
        resolve();
      }
    }, 33);
  });

  const videoBlob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };
  });

  return new File([videoBlob], 'Motion_Demo_Clip.webm', { type: 'video/webm' });
}
