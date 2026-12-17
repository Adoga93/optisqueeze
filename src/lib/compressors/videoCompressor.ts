import { CompressionOptions } from '../../types/compressor';

export interface VideoCompressionResult {
  blob: Blob;
  outputName: string;
  widthBefore: number;
  heightBefore: number;
  widthAfter: number;
  heightAfter: number;
  durationSec: number;
  notes: string;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function selectBestVideoMimeType(hasAudio: boolean): { mime: string; ext: string; codecLabel: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { mime: 'video/webm', ext: '.webm', codecLabel: 'WebM' };
  }

  // Prefer MP4 (H.264/AAC) for universal playability across QuickTime, Windows, iOS, Android, WhatsApp, and browsers
  const candidatesWithAudio = [
    { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: '.mp4', codecLabel: 'MP4 H.264 + AAC' },
    { mime: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: '.mp4', codecLabel: 'MP4 H.264 High + AAC' },
    { mime: 'video/mp4;codecs=avc1,mp4a.40.2', ext: '.mp4', codecLabel: 'MP4 H.264 + AAC' },
    { mime: 'video/mp4', ext: '.mp4', codecLabel: 'MP4' },
    { mime: 'video/webm;codecs=vp9,opus', ext: '.webm', codecLabel: 'WebM VP9 + Opus' },
    { mime: 'video/webm;codecs=vp8,opus', ext: '.webm', codecLabel: 'WebM VP8 + Opus' },
    { mime: 'video/webm', ext: '.webm', codecLabel: 'WebM' },
  ];

  const candidatesVideoOnly = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: '.mp4', codecLabel: 'MP4 H.264' },
    { mime: 'video/mp4;codecs=avc1', ext: '.mp4', codecLabel: 'MP4 H.264' },
    { mime: 'video/mp4', ext: '.mp4', codecLabel: 'MP4' },
    { mime: 'video/webm;codecs=vp9', ext: '.webm', codecLabel: 'WebM VP9' },
    { mime: 'video/webm;codecs=vp8', ext: '.webm', codecLabel: 'WebM VP8' },
    { mime: 'video/webm', ext: '.webm', codecLabel: 'WebM' },
  ];

  const list = hasAudio ? candidatesWithAudio : candidatesVideoOnly;
  for (const candidate of list) {
    if (MediaRecorder.isTypeSupported(candidate.mime)) {
      return candidate;
    }
  }

  return { mime: 'video/webm', ext: '.webm', codecLabel: 'WebM' };
}

function getMinimumSafeBitrateBps(width: number, height: number): number {
  const pixels = width * height;
  if (pixels >= 1920 * 1080 * 0.9) return 2_400_000; // 1080p minimum 2.4 Mbps for clean crisp motion
  if (pixels >= 1280 * 720 * 0.9) return 1_300_000;  // 720p minimum 1.3 Mbps
  return 750_000;                                    // 480p minimum 750 kbps
}

export async function compressVideo(
  file: File,
  options: CompressionOptions,
  onProgress?: (percent: number, statusText?: string) => void
): Promise<VideoCompressionResult> {
  onProgress?.(2, 'Analyzing video stream...');

  const videoUrl = URL.createObjectURL(file);

  // Mount video inside a tiny hidden DOM container so browser hardware decoders NEVER throttle or drop frames
  const hiddenHost = document.createElement('div');
  hiddenHost.setAttribute('aria-hidden', 'true');
  hiddenHost.style.cssText =
    'position:fixed;bottom:0;right:0;width:2px;height:2px;opacity:0.001;pointer-events:none;overflow:hidden;z-index:-1;';

  const video = document.createElement('video');
  video.src = videoUrl;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  // Keep muted=false when routing through WebAudio so audio tracks are audible to the AudioContext destination (silent to speakers)
  video.muted = !options.videoPreserveAudio;
  video.volume = 1.0;

  hiddenHost.appendChild(video);
  document.body.appendChild(hiddenHost);

  let audioCtx: AudioContext | null = null;
  let canvasStream: MediaStream | null = null;
  let combinedStream: MediaStream | null = null;
  let wakeLock: { release: () => Promise<void> } | null = null;

  try {
    // Keep screen awake on mobile/laptop while real-time video encoding runs
    try {
      const navWithWake = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (navWithWake.wakeLock) {
        wakeLock = await navWithWake.wakeLock.request('screen');
      }
    } catch {
      // Ignore if wake lock is unsupported or denied
    }
    // 1. Wait for metadata AND first decodable frame
    await new Promise<void>((resolve, reject) => {
      const timeoutId = setTimeout(
        () => reject(new Error('Video loading timed out — format may not be supported by this browser')),
        30000
      );

      const onReady = () => {
        clearTimeout(timeoutId);
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('error', onErr);
        resolve();
      };

      const onErr = () => {
        clearTimeout(timeoutId);
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('error', onErr);
        reject(new Error('Browser could not decode this video file'));
      };

      if (video.readyState >= 2) {
        clearTimeout(timeoutId);
        resolve();
      } else {
        video.addEventListener('loadeddata', onReady);
        video.addEventListener('error', onErr);
      }
    });

    onProgress?.(6, 'Configuring optimal bitrate & codec...');

    const origWidth = video.videoWidth || 1280;
    const origHeight = video.videoHeight || 720;
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const origBitrateBps = (file.size * 8) / duration;

    // 2. Determine target dimensions
    let maxDim = 1920;
    if (options.videoResolution === 'original') maxDim = Math.max(origWidth, origHeight);
    else if (options.videoResolution === '1080p') maxDim = 1920;
    else if (options.videoResolution === '720p') maxDim = 1280;
    else if (options.videoResolution === '480p') maxDim = 854;

    // 3. Calculate intelligent, quality-safe video bitrate
    const audioBitrateBps = options.videoPreserveAudio
      ? options.mode === 'lossless'
        ? 192_000
        : 128_000
      : 0;

    let targetBitrateBps = options.videoBitrateKbps * 1000;

    if (options.mode === 'target_size' && options.targetSizeMB) {
      // Reserve 8% container overhead + audio track budget
      const totalTargetBits = options.targetSizeMB * 8 * 1024 * 1024 * 0.92;
      const computedVideoBps = Math.round(totalTargetBits / duration) - audioBitrateBps;
      targetBitrateBps = Math.max(450_000, Math.min(computedVideoBps, 12_000_000));

      // Automatically step down resolution if requested target bitrate is tight for high-res
      if (targetBitrateBps < 1_800_000 && maxDim > 1280) {
        maxDim = 1280;
      }
      if (targetBitrateBps < 900_000 && maxDim > 854) {
        maxDim = 854;
      }
    } else {
      // Never exceed a fraction of the source bitrate (prevents inflating an already-compressed video)
      const ratio = options.mode === 'lossless' ? 0.72 : options.mode === 'extreme' ? 0.35 : 0.52;
      const maxVideoBudget = Math.max(150_000, Math.round(origBitrateBps * ratio) - audioBitrateBps);
      targetBitrateBps = Math.min(targetBitrateBps, maxVideoBudget);
    }

    // Step down resolution automatically when bitrate budget is tight
    if (targetBitrateBps < 1_400_000 && maxDim > 1280) {
      maxDim = 1280;
    }
    if (targetBitrateBps < 700_000 && maxDim > 854) {
      maxDim = 854;
    }

    let targetWidth = origWidth;
    let targetHeight = origHeight;

    if (origWidth > maxDim || origHeight > maxDim) {
      if (origWidth >= origHeight) {
        targetWidth = maxDim;
        targetHeight = Math.round((origHeight * maxDim) / origWidth);
      } else {
        targetHeight = maxDim;
        targetWidth = Math.round((origWidth * maxDim) / origHeight);
      }
    }

    // Ensure even dimensions required by H.264 / VP9 codecs
    targetWidth = Math.max(2, targetWidth - (targetWidth % 2));
    targetHeight = Math.max(2, targetHeight - (targetHeight % 2));

    // Apply quality floor ONLY when the source bitrate is high enough to allow it without inflating
    if (options.mode !== 'target_size') {
      const safeFloor = getMinimumSafeBitrateBps(targetWidth, targetHeight);
      const sourceSafeCap = Math.max(150_000, Math.round(origBitrateBps * 0.75) - audioBitrateBps);
      targetBitrateBps = Math.max(targetBitrateBps, Math.min(safeFloor, sourceSafeCap));
    }

    // 4. Prepare high-quality rendering canvas & paint initial frame
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!ctx) throw new Error('Canvas 2D rendering context unavailable');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(video, 0, 0, targetWidth, targetHeight);

    const targetFps = options.videoFps || 30;
    canvasStream = canvas.captureStream(targetFps);

    // 5. Silently capture full-quality stereo audio via Web Audio API (muted from user speakers)
    let hasAudioTrack = false;
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    if (options.videoPreserveAudio) {
      try {
        const AudioContextCtor =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioContextCtor) {
          audioCtx = new AudioContextCtor();
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume();
          }
          const sourceNode = audioCtx.createMediaElementSource(video);
          const destNode = audioCtx.createMediaStreamDestination();
          // Connect ONLY to MediaStreamDestination — NOT audioCtx.destination — so it encodes silently!
          sourceNode.connect(destNode);

          const audioTracks = destNode.stream.getAudioTracks();
          if (audioTracks.length > 0) {
            tracks.push(...audioTracks);
            hasAudioTrack = true;
          }
        }
      } catch {
        // Fallback safely to muted video-only if audio graph is restricted
        video.muted = true;
        hasAudioTrack = false;
      }
    }

    combinedStream = new MediaStream(tracks);
    const { mime: chosenMime, ext: extension, codecLabel } = selectBestVideoMimeType(hasAudioTrack);

    const recorderOptions: MediaRecorderOptions = {
      mimeType: chosenMime,
      videoBitsPerSecond: targetBitrateBps,
    };
    if (hasAudioTrack && audioBitrateBps > 0) {
      recorderOptions.audioBitsPerSecond = audioBitrateBps;
    }

    const recorder = new MediaRecorder(combinedStream, recorderOptions);
    const chunks: Blob[] = [];

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    // CRITICAL: Register stop promise BEFORE calling recorder.stop() so zero trailing chunks are missed
    const stopPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const containerMime = chosenMime.split(';')[0];
        const finalBlob = new Blob(chunks, { type: containerMime });
        if (finalBlob.size === 0) {
          reject(new Error('Encoded video buffer was empty'));
        } else {
          resolve(finalBlob);
        }
      };
      recorder.onerror = (ev) => {
        reject(new Error(`MediaRecorder error: ${(ev as ErrorEvent).message || 'encoding failed'}`));
      };
    });

    // 6. Real-time frame-accurate capture loop (requestVideoFrameCallback with rAF fallback)
    video.currentTime = 0;
    const bitrateMbps = (targetBitrateBps / 1_000_000).toFixed(1);
    const durationStr = formatTime(duration);

    onProgress?.(8, `Encoding 00:00 / ${durationStr} · ${targetWidth}×${targetHeight} · ${bitrateMbps} Mbps`);

    recorder.start(1000);

    await new Promise<void>((resolve, reject) => {
      let finished = false;
      let vfcHandle: number | null = null;
      let rafHandle: number | null = null;
      let lastMediaTime = -1;
      let lastProgressAt = performance.now();
      let lastUiUpdateAt = 0;

      const cleanupLoops = () => {
        if (vfcHandle !== null && video.cancelVideoFrameCallback) {
          video.cancelVideoFrameCallback(vfcHandle);
          vfcHandle = null;
        }
        if (rafHandle !== null) {
          cancelAnimationFrame(rafHandle);
          rafHandle = null;
        }
        clearInterval(stallCheckInterval);
        video.removeEventListener('ended', handleEnded);
        video.removeEventListener('error', handleError);
      };

      const finishRecording = () => {
        if (finished) return;
        finished = true;
        cleanupLoops();

        const reachedTime = Math.max(lastMediaTime, video.currentTime || 0);
        if (duration > 5 && !video.ended && reachedTime < duration - 2.0) {
          if (recorder.state !== 'inactive') {
            try {
              recorder.stop();
            } catch {
              // ignore
            }
          }
          reject(
            new Error(
              `Video encoding stopped early at ${formatTime(reachedTime)} / ${durationStr}. Keep this browser tab open and active during video compression.`
            )
          );
          return;
        }

        // Paint the very last frame before stopping
        try {
          ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
        } catch {
          // ignore if video already released
        }
        if (recorder.state === 'recording') {
          try {
            recorder.requestData();
          } catch {
            // ignore
          }
          recorder.stop();
        }
        resolve();
      };

      const handleEnded = () => {
        finishRecording();
      };

      const handleError = () => {
        if (finished) return;
        finished = true;
        cleanupLoops();
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
        reject(new Error('Video playback interrupted during encoding'));
      };

      const updateProgressTelemetry = (mediaTime: number) => {
        const now = performance.now();
        if (mediaTime !== lastMediaTime) {
          lastMediaTime = mediaTime;
          lastProgressAt = now;
        }
        if (now - lastUiUpdateAt > 200) {
          lastUiUpdateAt = now;
          const pct = Math.min(96, 8 + Math.round((mediaTime / duration) * 88));
          onProgress?.(
            pct,
            `Encoding ${formatTime(mediaTime)} / ${durationStr} · ${targetWidth}×${targetHeight} · ${bitrateMbps} Mbps`
          );
        }
      };

      // Stall detector (checks video.currentTime directly so background rVFC throttling never false-triggers)
      const stallCheckInterval = setInterval(() => {
        if (finished) return;
        const current = video.currentTime || 0;
        if (current > lastMediaTime + 0.01) {
          lastMediaTime = current;
          lastProgressAt = performance.now();
          try {
            ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
          } catch {
            // ignore
          }
          updateProgressTelemetry(current);
        }
        if (video.ended || current >= duration - 0.05) {
          finishRecording();
          return;
        }
        if (performance.now() - lastProgressAt > 25000) {
          // Attempt nudge once before aborting with an explicit error
          if (video.paused) {
            video.play().catch(() => finishRecording());
            lastProgressAt = performance.now();
          } else {
            finishRecording();
          }
        }
      }, 2000);

      // Frame rendering loop
      if (typeof video.requestVideoFrameCallback === 'function') {
        const onVideoFrame = (_now: DOMHighResTimeStamp, metadata: { mediaTime: number }) => {
          if (finished) return;
          ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
          updateProgressTelemetry(metadata.mediaTime || video.currentTime);
          if (!video.ended) {
            vfcHandle = video.requestVideoFrameCallback!(onVideoFrame);
          }
        };
        vfcHandle = video.requestVideoFrameCallback(onVideoFrame);
      } else {
        const onAnimFrame = () => {
          if (finished) return;
          if (!video.paused && !video.ended) {
            ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
            updateProgressTelemetry(video.currentTime);
          }
          rafHandle = requestAnimationFrame(onAnimFrame);
        };
        rafHandle = requestAnimationFrame(onAnimFrame);
      }

      video.addEventListener('ended', handleEnded);
      video.addEventListener('error', handleError);

      video.play().catch((err) => {
        // If unmuted autoplay was blocked by browser policy, retry muted
        if (!video.muted) {
          video.muted = true;
          video.play().catch((err2) => {
            if (!finished) {
              finished = true;
              cleanupLoops();
              if (recorder.state !== 'inactive') recorder.stop();
              reject(new Error(`Video playback failed: ${err2.message}`));
            }
          });
        } else if (!finished) {
          finished = true;
          cleanupLoops();
          if (recorder.state !== 'inactive') recorder.stop();
          reject(new Error(`Video playback failed: ${err.message}`));
        }
      });
    });

    onProgress?.(98, 'Finalizing video container...');
    const compressedBlob = await stopPromise;

    onProgress?.(100, 'Complete');

    const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
    const outputName = `${baseName}_min${extension}`;

    const actualBitrateKbps = Math.round((compressedBlob.size * 8) / duration / 1000);
    const audioNote = hasAudioTrack ? 'audio preserved' : 'muted';

    return {
      blob: compressedBlob,
      outputName,
      widthBefore: origWidth,
      heightBefore: origHeight,
      widthAfter: targetWidth,
      heightAfter: targetHeight,
      durationSec: Math.round(duration),
      notes: `${targetWidth}×${targetHeight} · ${targetFps}fps · ~${actualBitrateKbps} kbps · ${codecLabel} (${audioNote})`,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (hiddenHost.parentNode) {
      hiddenHost.parentNode.removeChild(hiddenHost);
    }
    canvasStream?.getTracks().forEach((t) => t.stop());
    combinedStream?.getTracks().forEach((t) => t.stop());
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
    }
    if (wakeLock) {
      wakeLock.release().catch(() => {});
    }
    URL.revokeObjectURL(videoUrl);
  }
}
