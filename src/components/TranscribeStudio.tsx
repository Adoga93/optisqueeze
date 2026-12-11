import React, { useState, useRef } from 'react';
import {
  Mic,
  Square,
  Cloud,
  Laptop,
  UploadCloud,
  Loader2,
  Copy,
  Check,
  Download,
  FileAudio,
  Clock,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  TranscribeMode,
  LocalWhisperModel,
  TranscriptionResult,
  TranscribeProgress,
  transcribeWithCloudAI,
  transcribeOnDevice,
  formatTimestampShort,
  buildSrtContent,
} from '../lib/converters/transcriber';
import { downloadBlob, formatBytes } from '../lib/utils';

export const TranscribeStudio: React.FC = () => {
  const [mode, setMode] = useState<TranscribeMode>('cloud');
  const [localModel, setLocalModel] = useState<LocalWhisperModel>('Xenova/whisper-tiny');
  const [language, setLanguage] = useState<string>('english');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);

  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [progress, setProgress] = useState<TranscribeProgress | null>(null);
  const [result, setResult] = useState<TranscriptionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showTimestamps, setShowTimestamps] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const handleFilePicked = (file: File) => {
    setSelectedFile(file);
    setResult(null);
    setError(null);
    setProgress(null);
  };

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
        const recordedFile = new File([blob], `Voice_Recording_${Date.now()}.${ext}`, {
          type: blob.type,
        });
        handleFilePicked(recordedFile);
        setIsRecording(false);
        setRecordingSeconds(0);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Microphone access failed: ${err.message}`
          : 'Could not access microphone.'
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleTranscribe = async () => {
    if (!selectedFile || isTranscribing) return;
    setIsTranscribing(true);
    setError(null);
    setResult(null);

    try {
      const res =
        mode === 'cloud'
          ? await transcribeWithCloudAI(selectedFile, setProgress)
          : await transcribeOnDevice(selectedFile, localModel, language, setProgress);

      setResult(res);
      confetti({
        particleCount: 45,
        spread: 65,
        origin: { y: 0.75 },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transcription failed.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    const textToCopy = showTimestamps
      ? result.segments
          .map((s) => `[${formatTimestampShort(s.start)}] ${s.text}`)
          .join('\n')
      : result.text;

    await navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadTxt = () => {
    if (!result || !selectedFile) return;
    const base = selectedFile.name.replace(/\.[^/.]+$/, '');
    const content = showTimestamps
      ? result.segments
          .map((s) => `[${formatTimestampShort(s.start)}] ${s.text}`)
          .join('\n')
      : result.text;
    downloadBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), `${base}_transcript.txt`);
  };

  const handleDownloadSrt = () => {
    if (!result || !selectedFile) return;
    const base = selectedFile.name.replace(/\.[^/.]+$/, '');
    const srt = buildSrtContent(result.segments);
    downloadBlob(new Blob([srt], { type: 'text/plain;charset=utf-8' }), `${base}_subtitles.srt`);
  };

  return (
    <div className="space-y-6">
      {/* Mode Selector: Cloud AI vs On-Device */}
      <div className="bg-surface border border-border-subtle rounded-2xl p-4 sm:p-5">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-ink">Choose how you want to transcribe</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Pick Cloud AI for instant speed, or On-Device for 100% offline privacy.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setMode('cloud')}
            className={`p-4 rounded-xl border text-left transition-all ${
              mode === 'cloud'
                ? 'bg-elevated border-accent shadow-xs'
                : 'bg-surface-alt border-border-subtle hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-sky-accent" />
                <span className="text-sm font-semibold text-ink">Transcribe with Cloud AI</span>
              </div>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-sky-500/15 text-sky-accent">
                Instant · Mobile Friendly
              </span>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              Fastest results with no model download. Extracts audio locally and transcribes securely via Cloudflare Workers AI.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMode('local')}
            className={`p-4 rounded-xl border text-left transition-all ${
              mode === 'local'
                ? 'bg-elevated border-accent shadow-xs'
                : 'bg-surface-alt border-border-subtle hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Laptop className="w-4 h-4 text-accent" />
                <span className="text-sm font-semibold text-ink">Transcribe on Your Device</span>
              </div>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-accent/15 text-accent">
                100% Offline · Private
              </span>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              Audio never leaves your computer. Downloads a ~75 MB speech model once and saves it in your browser.
            </p>
          </button>
        </div>

        {/* Local Model Options */}
        {mode === 'local' && (
          <div className="mt-4 pt-3 border-t border-border-subtle flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-ink-muted">Speech Model:</span>
              <select
                value={localModel}
                onChange={(e) => setLocalModel(e.target.value as LocalWhisperModel)}
                disabled={isTranscribing}
                className="px-2.5 py-1 rounded-lg bg-surface-alt border border-border-subtle text-ink"
              >
                <option value="Xenova/whisper-tiny">Whisper Tiny (~75 MB · Faster)</option>
                <option value="Xenova/whisper-base">Whisper Base (~145 MB · More Accurate)</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-ink-muted">Language:</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                disabled={isTranscribing}
                className="px-2.5 py-1 rounded-lg bg-surface-alt border border-border-subtle text-ink"
              >
                <option value="english">English</option>
                <option value="auto">Auto-detect</option>
                <option value="spanish">Spanish</option>
                <option value="french">French</option>
                <option value="german">German</option>
                <option value="portuguese">Portuguese</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-accent ml-auto">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Zero server upload</span>
            </div>
          </div>
        )}
      </div>

      {/* Dropzone & Mic Recorder */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f) handleFilePicked(f);
        }}
        className="border-2 border-dashed border-border-strong hover:border-accent/60 bg-surface rounded-2xl p-8 text-center transition-all"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,video/*,.mp3,.wav,.m4a,.ogg,.webm,.mp4,.mov"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFilePicked(f);
            e.target.value = '';
          }}
        />

        <div className="w-12 h-12 rounded-2xl bg-elevated border border-border-subtle flex items-center justify-center mx-auto mb-3 text-accent">
          <FileAudio className="w-6 h-6" />
        </div>

        {selectedFile ? (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold text-ink">{selectedFile.name}</p>
              <p className="text-xs text-ink-muted mt-0.5">
                {formatBytes(selectedFile.size)} · Ready to transcribe ({mode === 'cloud' ? 'Cloud AI' : 'On-Device'})
              </p>
            </div>

            <div className="flex items-center justify-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={handleTranscribe}
                disabled={isTranscribing}
                className="px-5 py-2.5 text-xs font-semibold bg-accent hover:bg-accent-hover text-on-accent rounded-xl shadow-xs flex items-center gap-2 disabled:opacity-50"
              >
                {isTranscribing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {progress?.stage || 'Working...'}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    {mode === 'cloud' ? 'Transcribe with Cloud AI' : 'Transcribe on Your Device'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isTranscribing}
                className="px-4 py-2.5 text-xs font-medium bg-elevated hover:bg-active border border-border-subtle rounded-xl text-ink disabled:opacity-50"
              >
                Choose another file
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-ink">
                Drop an audio or video file, or record your voice
              </h3>
              <p className="text-xs text-ink-muted mt-1">
                Supports MP3, WAV, M4A, OGG, WebM, MP4, and MOV
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2.5 text-xs font-semibold bg-accent hover:bg-accent-hover text-on-accent rounded-xl shadow-xs flex items-center gap-2"
              >
                <UploadCloud className="w-4 h-4" />
                Select Audio / Video
              </button>

              {!isRecording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="px-4 py-2.5 text-xs font-medium bg-elevated hover:bg-active border border-border-subtle rounded-xl text-ink flex items-center gap-2"
                >
                  <Mic className="w-4 h-4 text-red-accent" />
                  Record from Mic
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="px-4 py-2.5 text-xs font-semibold bg-red-600 hover:bg-red-500 text-white rounded-xl flex items-center gap-2 animate-pulse"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop Recording ({formatTimestampShort(recordingSeconds)})
                </button>
              )}
            </div>
          </div>
        )}

        {isTranscribing && progress && (
          <div className="max-w-md mx-auto mt-5 space-y-1.5">
            <div className="w-full h-2 bg-elevated rounded-full overflow-hidden">
              <div
                className="h-full bg-accent transition-all duration-200"
                style={{ width: `${Math.min(100, Math.max(5, progress.percent))}%` }}
              />
            </div>
            <p className="text-[11px] text-ink-muted">
              {progress.stage} ({progress.percent}%)
            </p>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-accent">
          {error}
        </div>
      )}

      {/* Transcript Output */}
      {result && (
        <div className="bg-surface border border-border-subtle rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-border-subtle bg-surface-alt flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-ink">Transcript</span>
              <span className="text-[11px] text-ink-muted font-mono">
                {formatTimestampShort(result.durationSec)} ·{' '}
                {result.mode === 'cloud' ? 'Cloud AI' : 'On-Device'}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowTimestamps((v) => !v)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 ${
                  showTimestamps
                    ? 'bg-active border-border-active text-ink'
                    : 'bg-surface border-border-subtle text-ink-muted hover:text-ink'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                Timestamps
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1.5 text-xs font-medium bg-elevated hover:bg-active border border-border-subtle rounded-lg text-ink flex items-center gap-1.5"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-accent" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadTxt}
                className="px-3 py-1.5 text-xs font-medium bg-elevated hover:bg-active border border-border-subtle rounded-lg text-ink flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                .TXT
              </button>

              {result.segments.length > 0 && (
                <button
                  type="button"
                  onClick={handleDownloadSrt}
                  className="px-3 py-1.5 text-xs font-semibold bg-accent hover:bg-accent-hover text-on-accent rounded-lg flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  .SRT Subtitles
                </button>
              )}
            </div>
          </div>

          <div className="p-5 max-h-[420px] overflow-y-auto text-sm text-ink leading-relaxed">
            {!result.text ? (
              <p className="text-ink-muted italic">No speech was detected in this audio.</p>
            ) : showTimestamps && result.segments.length > 0 ? (
              <div className="space-y-2.5">
                {result.segments.map((seg, i) => (
                  <div key={i} className="flex gap-3">
                    <span className="font-mono text-xs text-accent shrink-0 pt-0.5">
                      [{formatTimestampShort(seg.start)}]
                    </span>
                    <span>{seg.text}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="whitespace-pre-wrap">{result.text}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
