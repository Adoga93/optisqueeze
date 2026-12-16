import React, { useState, useRef, useEffect } from 'react';
import {
  UserSquare2,
  UploadCloud,
  Download,
  RotateCcw,
  ZoomIn,
  Sun,
  Printer,
  CheckCircle2,
  Info,
  Eye,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  PASSPORT_PRESETS,
  PassportPresetId,
  CropTransform,
  drawPassportToCanvas,
  exportPassportJpeg,
  exportPassportSheetPdf,
} from '../lib/converters/passportPhoto';
import { downloadBlob, formatBytes } from '../lib/utils';

export const PassportPhotoStudio: React.FC = () => {
  const [presetId, setPresetId] = useState<PassportPresetId>('ng_digital');
  const preset = PASSPORT_PRESETS.find((p) => p.id === presetId) || PASSPORT_PRESETS[0];

  const [sourceImage, setSourceImage] = useState<HTMLCanvasElement | null>(null);
  const [sourceName, setSourceName] = useState<string>('');
  const [transform, setTransform] = useState<CropTransform>({
    zoom: 1.1,
    offsetX: 0,
    offsetY: 0,
    brightness: 100,
  });
  const [showGuide, setShowGuide] = useState<boolean>(true);
  const [sheetCopies, setSheetCopies] = useState<1 | 4 | 8>(8);
  const [lastExportInfo, setLastExportInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  const loadPhotoFile = (file: File) => {
    setError(null);
    setLastExportInfo(null);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      // Release previous offscreen canvas backing store before allocating a new one
      if (sourceImage) {
        sourceImage.width = 0;
        sourceImage.height = 0;
      }
      // Downscale giant 12MP-48MP phone photos once to max 1200px so mobile dragging stays light
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const workCanvas = document.createElement('canvas');
      workCanvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      workCanvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const wCtx = workCanvas.getContext('2d');
      if (wCtx) {
        wCtx.drawImage(img, 0, 0, workCanvas.width, workCanvas.height);
      }
      setSourceImage(workCanvas);
      setSourceName(file.name);
      setTransform({ zoom: 1.08, offsetX: 0, offsetY: 0, brightness: 100 });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError('Could not load this image. Please try a JPG, PNG, or WebP photo.');
    };
    img.src = url;
  };

  // Re-render live preview directly onto target canvas (zero allocation during drag)
  useEffect(() => {
    if (!sourceImage || !previewCanvasRef.current) return;
    drawPassportToCanvas(previewCanvasRef.current, sourceImage, preset, transform);
  }, [sourceImage, preset, transform]);

  // Prevent mobile pull-to-refresh / page scroll when dragging the photo on touchscreens
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const preventTouch = (e: TouchEvent) => {
      e.preventDefault();
    };
    canvas.addEventListener('touchstart', preventTouch, { passive: false });
    canvas.addEventListener('touchmove', preventTouch, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', preventTouch);
      canvas.removeEventListener('touchmove', preventTouch);
    };
  }, [sourceImage]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: transform.offsetX,
      origY: transform.offsetY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const canvas = previewCanvasRef.current;
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dx = ((e.clientX - drag.startX) / Math.max(1, rect.width)) * 2;
    const dy = ((e.clientY - drag.startY) / Math.max(1, rect.height)) * 2;
    const nextX = Math.max(-1, Math.min(1, drag.origX + dx));
    const nextY = Math.max(-1, Math.min(1, drag.origY + dy));
    setTransform((prev) => ({
      ...prev,
      offsetX: nextX,
      offsetY: nextY,
    }));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleDownloadJpeg = async () => {
    if (!sourceImage) return;
    setError(null);
    try {
      const { blob, filename } = await exportPassportJpeg(sourceImage, preset, transform);
      downloadBlob(blob, filename);
      setLastExportInfo(
        `Downloaded ${filename} (${preset.widthPx} × ${preset.heightPx} px · ${formatBytes(blob.size)})`
      );
      confetti({ particleCount: 45, spread: 65, origin: { y: 0.75 } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export passport photo.');
    }
  };

  const handleDownloadSheetPdf = async () => {
    if (!sourceImage) return;
    setError(null);
    try {
      const { blob, filename, count } = await exportPassportSheetPdf(
        sourceImage,
        preset,
        transform,
        sheetCopies
      );
      downloadBlob(blob, filename);
      setLastExportInfo(
        `Downloaded printable A4 sheet (${count} ${count === 1 ? 'copy' : 'copies'} at ${preset.printWidthMm} × ${preset.printHeightMm} mm · ${formatBytes(blob.size)})`
      );
      confetti({ particleCount: 45, spread: 65, origin: { y: 0.75 } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create printable sheet.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Helpful Tip + Specs Banner */}
      <div className="p-3.5 bg-surface border border-border-subtle rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <Info className="w-4 h-4 text-accent shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-ink">
              For best results, snap your photo in front of a plain white or light-colored wall.
            </p>
            <p className="text-ink-muted mt-0.5">
              Specs: <span className="font-mono text-ink">{preset.widthPx} × {preset.heightPx} px</span> ·{' '}
              <span className="font-mono text-ink">{preset.printWidthMm} × {preset.printHeightMm} mm</span> · Under 2 MB · Even lighting, no shadows.
            </p>
          </div>
        </div>

        <select
          value={presetId}
          onChange={(e) => setPresetId(e.target.value as PassportPresetId)}
          className="px-3 py-1.5 rounded-lg bg-surface-alt border border-border-subtle text-ink text-xs font-medium shrink-0"
        >
          {PASSPORT_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {!sourceImage ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) loadPhotoFile(f);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-border-strong hover:border-accent/60 bg-surface rounded-2xl p-10 text-center cursor-pointer transition-all"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) loadPhotoFile(f);
              e.target.value = '';
            }}
          />
          <div className="w-12 h-12 rounded-2xl bg-elevated border border-border-subtle flex items-center justify-center mx-auto mb-3 text-accent">
            <UserSquare2 className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-ink mb-1">
            Upload a portrait photo to resize &amp; align
          </h3>
          <p className="text-xs text-ink-muted max-w-md mx-auto mb-5">
            Instant cropping to exact {preset.widthPx} × {preset.heightPx} px (under 2 MB) plus an optional printable {preset.printWidthMm} × {preset.printHeightMm} mm A4 sheet — 100% in your browser.
          </p>
          <button
            type="button"
            className="px-5 py-2.5 text-xs font-semibold bg-accent hover:bg-accent-hover text-on-accent rounded-xl shadow-xs inline-flex items-center gap-2"
          >
            <UploadCloud className="w-4 h-4" />
            Select Portrait Photo
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Interactive Cropper Preview */}
          <div className="lg:col-span-6 bg-surface border border-border-subtle rounded-2xl p-5 flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-3 text-xs">
              <span className="text-ink-muted truncate max-w-[220px]">{sourceName}</span>
              <label className="flex items-center gap-1.5 text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={showGuide}
                  onChange={(e) => setShowGuide(e.target.checked)}
                  className="rounded accent-[var(--accent-emerald)]"
                />
                <Eye className="w-3.5 h-3.5 text-accent" />
                <span>Face guide</span>
              </label>
            </div>

            <div className="relative rounded-xl overflow-hidden border border-border-strong shadow-md bg-white select-none overscroll-none">
              <canvas
                ref={previewCanvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                  width: preset.widthPx === preset.heightPx ? 300 : 270,
                  height: preset.widthPx === preset.heightPx ? 300 : 360,
                  touchAction: 'none',
                }}
                className="block cursor-grab active:cursor-grabbing touch-none"
              />

              {/* Non-exported alignment guide overlay */}
              {showGuide && (
                <svg
                  viewBox="0 0 300 400"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <ellipse
                    cx="150"
                    cy="168"
                    rx="74"
                    ry="98"
                    fill="none"
                    stroke="#0E9F6E"
                    strokeWidth="2"
                    strokeDasharray="6 4"
                    opacity="0.75"
                  />
                  <path
                    d="M 45 400 Q 150 285 255 400"
                    fill="none"
                    stroke="#0E9F6E"
                    strokeWidth="2"
                    strokeDasharray="6 4"
                    opacity="0.6"
                  />
                  <line
                    x1="82"
                    y1="152"
                    x2="218"
                    y2="152"
                    stroke="#0E9F6E"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.55"
                  />
                </svg>
              )}
            </div>

            <p className="text-[11px] text-ink-muted mt-3">
              Drag the photo to center your face inside the green guide
            </p>
          </div>

          {/* Controls & Export */}
          <div className="lg:col-span-6 bg-surface border border-border-subtle rounded-2xl p-5 space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-ink">{preset.label}</h3>
              <p className="text-xs text-ink-muted mt-0.5">{preset.subtitle}</p>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <div className="flex justify-between mb-1.5">
                  <span className="text-ink-secondary font-medium flex items-center gap-1.5">
                    <ZoomIn className="w-3.5 h-3.5 text-accent" />
                    Zoom
                  </span>
                  <span className="font-mono text-ink">{transform.zoom.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.02}
                  value={transform.zoom}
                  onChange={(e) =>
                    setTransform((prev) => ({ ...prev, zoom: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--accent-emerald)] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1.5">
                  <span className="text-ink-secondary font-medium flex items-center gap-1.5">
                    <Sun className="w-3.5 h-3.5 text-amber-accent" />
                    Brighten Photo / Wall
                  </span>
                  <span className="font-mono text-ink">{transform.brightness}%</span>
                </div>
                <input
                  type="range"
                  min={90}
                  max={135}
                  step={1}
                  value={transform.brightness}
                  onChange={(e) =>
                    setTransform((prev) => ({ ...prev, brightness: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--accent-emerald)] cursor-pointer"
                />
              </div>
            </div>

            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                onClick={handleDownloadJpeg}
                className="w-full py-2.5 px-4 text-xs font-semibold bg-accent hover:bg-accent-hover text-on-accent rounded-xl shadow-xs flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Download Passport JPEG ({preset.widthPx} × {preset.heightPx} px)
              </button>

              <div className="flex gap-2">
                <select
                  value={sheetCopies}
                  onChange={(e) => setSheetCopies(Number(e.target.value) as 1 | 4 | 8)}
                  className="px-2.5 py-2.5 text-xs font-medium bg-surface-alt border border-border-subtle text-ink rounded-xl shrink-0"
                  title="Copies on printable PDF"
                >
                  <option value={1}>1 copy</option>
                  <option value={4}>4 copies</option>
                  <option value={8}>8 copies</option>
                </select>
                <button
                  type="button"
                  onClick={handleDownloadSheetPdf}
                  className="flex-1 py-2.5 px-4 text-xs font-medium bg-elevated hover:bg-active border border-border-subtle text-ink rounded-xl flex items-center justify-center gap-2"
                >
                  <Printer className="w-4 h-4 text-sky-accent" />
                  Printable A4 PDF ({preset.printWidthMm} × {preset.printHeightMm} mm)
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setTransform({ zoom: 1.08, offsetX: 0, offsetY: 0, brightness: 100 })
                  }
                  className="text-ink-muted hover:text-ink flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset crop
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSourceImage(null);
                    setLastExportInfo(null);
                  }}
                  className="text-ink-muted hover:text-ink underline"
                >
                  Choose another photo
                </button>
              </div>
            </div>

            {lastExportInfo && (
              <div className="p-3 bg-accent/10 border border-accent/30 rounded-xl text-xs text-ink flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
                <span>{lastExportInfo}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-accent">
          {error}
        </div>
      )}
    </div>
  );
};
