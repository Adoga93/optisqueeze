export type TranscribeMode = 'cloud' | 'local';
export type LocalWhisperModel = 'Xenova/whisper-tiny' | 'Xenova/whisper-base';

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface TranscriptionResult {
  text: string;
  segments: TranscriptSegment[];
  mode: TranscribeMode;
  durationSec: number;
}

export interface TranscribeProgress {
  stage: string;
  percent: number;
}

/**
 * Decodes any browser-supported audio or video file into a 16 kHz mono Float32Array.
 */
export async function decodeAudioTo16kMono(file: File): Promise<{
  pcm: Float32Array;
  durationSec: number;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();

  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const targetSampleRate = 16000;
    const totalSamples = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));
    const offline = new OfflineAudioContext(1, totalSamples, targetSampleRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return {
      pcm: rendered.getChannelData(0),
      durationSec: decoded.duration,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Encodes a 16 kHz mono Float32Array slice into a compact 16-bit PCM WAV buffer.
 */
function encodeWav16kMono(samples: Float32Array): ArrayBuffer {
  const sampleRate = 16000;
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

/**
 * Transcribes audio/video using Cloudflare Workers AI (/api/transcribe).
 * Automatically extracts 16 kHz mono audio and chunks long recordings so
 * even large video files upload quickly and stay under Worker limits.
 */
export async function transcribeWithCloudAI(
  file: File,
  onProgress?: (p: TranscribeProgress) => void
): Promise<TranscriptionResult> {
  onProgress?.({ stage: 'Extracting audio track...', percent: 10 });
  const { pcm, durationSec } = await decodeAudioTo16kMono(file);

  const CHUNK_SECONDS = 30;
  const chunkSamples = CHUNK_SECONDS * 16000;
  const totalChunks = Math.max(1, Math.ceil(pcm.length / chunkSamples));

  const texts: string[] = [];
  const segments: TranscriptSegment[] = [];

  for (let c = 0; c < totalChunks; c++) {
    const startSample = c * chunkSamples;
    const endSample = Math.min(pcm.length, startSample + chunkSamples);
    const slice = pcm.subarray(startSample, endSample);
    const wavBuffer = encodeWav16kMono(slice);

    onProgress?.({
      stage:
        totalChunks > 1
          ? `Transcribing with Cloud AI (part ${c + 1}/${totalChunks})...`
          : 'Transcribing with Cloud AI...',
      percent: 15 + Math.round((c / totalChunks) * 80),
    });

    let response: Response | null = null;
    let lastErrText = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      response = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'audio/wav' },
        body: wavBuffer,
      });

      if (response.ok) break;
      lastErrText = await response.text().catch(() => '');
      if (response.status >= 500 && attempt < 2) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      break;
    }

    if (!response || !response.ok) {
      let parsedErr = '';
      try {
        parsedErr = (JSON.parse(lastErrText) as { error?: string }).error || '';
      } catch {
        parsedErr = lastErrText.slice(0, 140);
      }
      throw new Error(
        parsedErr ||
          `Cloud AI transcription failed (HTTP ${response?.status ?? 'network'}). Try "On Your Device" mode.`
      );
    }

    const data = (await response.json().catch(() => ({}))) as {
      text?: string;
      words?: Array<{ word: string; start: number; end: number }>;
    };

    const chunkText = (data.text || '').trim();
    if (chunkText) {
      texts.push(chunkText);
      const offsetSec = c * CHUNK_SECONDS;
      const chunkDuration = (endSample - startSample) / 16000;
      segments.push({
        start: offsetSec,
        end: offsetSec + chunkDuration,
        text: chunkText,
      });
    }
  }

  onProgress?.({ stage: 'Done', percent: 100 });
  return {
    text: texts.join(' ').trim(),
    segments,
    mode: 'cloud',
    durationSec,
  };
}

let cachedPipelineModel: string | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cachedPipelineInstance: any = null;

/**
 * Transcribes audio/video 100% locally in the browser using Whisper via Transformers.js.
 */
export async function transcribeOnDevice(
  file: File,
  modelId: LocalWhisperModel = 'Xenova/whisper-tiny',
  language: string = 'english',
  onProgress?: (p: TranscribeProgress) => void
): Promise<TranscriptionResult> {
  onProgress?.({ stage: 'Decoding audio locally...', percent: 5 });
  const { pcm, durationSec } = await decodeAudioTo16kMono(file);

  onProgress?.({ stage: 'Loading offline speech engine...', percent: 12 });
  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowLocalModels = false;
  if (env.backends?.onnx?.wasm) {
    env.backends.onnx.wasm.wasmPaths =
      'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/';
  }

  if (!cachedPipelineInstance || cachedPipelineModel !== modelId) {
    const fileProgress = new Map<string, number>();

    const createPipe = async (device: 'webgpu' | 'wasm') =>
      pipeline('automatic-speech-recognition', modelId, {
        device,
        dtype: device === 'webgpu' ? 'fp32' : 'q8',
        progress_callback: (info: { status?: string; file?: string; progress?: number }) => {
          if (info.status === 'progress' && info.file && typeof info.progress === 'number') {
            fileProgress.set(info.file, info.progress);
            const avg =
              Array.from(fileProgress.values()).reduce((a, b) => a + b, 0) /
              Math.max(1, fileProgress.size);
            onProgress?.({
              stage: `Downloading offline model (${Math.round(avg)}%)...`,
              percent: 15 + Math.round(avg * 0.45),
            });
          }
        },
      });

    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    try {
      cachedPipelineInstance = await createPipe(hasWebGpu ? 'webgpu' : 'wasm');
    } catch {
      cachedPipelineInstance = await createPipe('wasm');
    }
    cachedPipelineModel = modelId;
  }

  const CHUNK_SECONDS = 30;
  const chunkSamples = CHUNK_SECONDS * 16000;
  const totalChunks = Math.max(1, Math.ceil(pcm.length / chunkSamples));
  const texts: string[] = [];
  const segments: TranscriptSegment[] = [];

  for (let c = 0; c < totalChunks; c++) {
    const startSample = c * chunkSamples;
    const endSample = Math.min(pcm.length, startSample + chunkSamples);
    const slice = pcm.subarray(startSample, endSample);

    onProgress?.({
      stage:
        totalChunks > 1
          ? `Transcribing on your device (part ${c + 1}/${totalChunks})...`
          : 'Transcribing on your device...',
      percent: 60 + Math.round((c / totalChunks) * 38),
    });

    const output = (await cachedPipelineInstance(slice, {
      return_timestamps: true,
      ...(language && language !== 'auto' ? { language } : {}),
    })) as {
      text?: string;
      chunks?: Array<{ text: string; timestamp: [number | null, number | null] }>;
    };

    const offsetSec = c * CHUNK_SECONDS;
    if (output.chunks && output.chunks.length > 0) {
      for (let idx = 0; idx < output.chunks.length; idx++) {
        const ch = output.chunks[idx];
        const t = ch.text.trim();
        if (!t) continue;
        const s = offsetSec + (ch.timestamp?.[0] ?? idx * 5);
        const e =
          offsetSec +
          (ch.timestamp?.[1] ??
            output.chunks[idx + 1]?.timestamp?.[0] ??
            Math.min(CHUNK_SECONDS, (ch.timestamp?.[0] ?? idx * 5) + 5));
        segments.push({ start: s, end: e, text: t });
      }
    } else if (output.text?.trim()) {
      segments.push({
        start: offsetSec,
        end: offsetSec + (endSample - startSample) / 16000,
        text: output.text.trim(),
      });
    }

    if (output.text?.trim()) {
      texts.push(output.text.trim());
    }
  }

  onProgress?.({ stage: 'Done', percent: 100 });
  return {
    text: (texts.join(' ') || segments.map((s) => s.text).join(' ')).trim(),
    segments,
    mode: 'local',
    durationSec,
  };
}

export function formatTimestampSrt(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function formatTimestampShort(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function buildSrtContent(segments: TranscriptSegment[]): string {
  return segments
    .filter((s) => s.text.trim().length > 0)
    .map(
      (s, i) =>
        `${i + 1}\n${formatTimestampSrt(s.start)} --> ${formatTimestampSrt(s.end)}\n${s.text.trim()}\n`
    )
    .join('\n');
}
