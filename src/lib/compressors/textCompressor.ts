import { CompressionOptions } from '../../types/compressor';

export interface TextCompressionResult {
  blob: Blob;
  outputName: string;
  notes: string;
}

export async function compressTextDocument(
  file: File,
  _options: CompressionOptions,
  onProgress?: (percent: number) => void
): Promise<TextCompressionResult> {
  onProgress?.(20);
  const text = await file.text();
  onProgress?.(50);

  const name = file.name.toLowerCase();
  let minified = text;
  let notes = 'Stripped whitespace and redundant spacing';

  if (name.endsWith('.json')) {
    try {
      const parsed = JSON.parse(text);
      minified = JSON.stringify(parsed);
      notes = 'Minified JSON AST, removed all indentation & whitespace';
    } catch {
      minified = text.replace(/\s+/g, ' ').trim();
    }
  } else if (name.endsWith('.csv')) {
    minified = text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .join('\n');
    notes = 'Trimmed trailing separators and blank lines';
  } else if (name.endsWith('.html') || name.endsWith('.xml')) {
    minified = text
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\s+/g, ' ')
      .replace(/>\s+</g, '><')
      .trim();
    notes = 'Minified markup and removed comments';
  } else {
    // Normal text / markdown
    minified = text
      .split('\n')
      .map((line) => line.trimEnd())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  onProgress?.(85);

  const blob = new Blob([minified], { type: file.type || 'text/plain' });
  const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
  const ext = file.name.substring(file.name.lastIndexOf('.')) || '.txt';
  const outputName = `${baseName}_min${ext}`;

  onProgress?.(100);

  return {
    blob,
    outputName,
    notes,
  };
}
