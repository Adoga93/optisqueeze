import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  Split,
  Columns2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  CheckCircle2,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { FileItem } from '../types/compressor';
import { formatBytes, downloadBlob } from '../lib/utils';

interface ComparisonModalProps {
  item: FileItem | null;
  onClose: () => void;
}

export const ComparisonModal: React.FC<ComparisonModalProps> = ({ item, onClose }) => {
  const [sliderPos, setSliderPos] = useState(50);
  const [viewMode, setViewMode] = useState<'split' | 'side-by-side'>('split');
  const [zoom, setZoom] = useState(1);
  const [origUrl, setOrigUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;

    // Generate object URL for original file
    const url = URL.createObjectURL(item.file);
    setOrigUrl(url);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [item]);

  if (!item) return null;

  const isMedia = item.typeCategory === 'image';
  const isVideo = item.typeCategory === 'video';

  const handleDownload = () => {
    if (item.compressedBlob && item.compressedName) {
      downloadBlob(item.compressedBlob, item.compressedName);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between gap-4 bg-neutral-950/60">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-white truncate flex items-center gap-2">
              <span>Quality Verification & Inspection</span>
            </h3>
            <p className="text-xs text-neutral-400 truncate mt-0.5">
              {item.name}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleDownload}
              className="px-3.5 py-1.5 text-xs font-semibold text-neutral-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download Result
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800 transition-colors"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Compression Metrics Banner */}
        <div className="px-6 py-3 bg-neutral-950 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
          <div className="flex items-center gap-4">
            <div>
              <span className="text-neutral-500 block text-[10px] uppercase tracking-wider font-sans">Original Size</span>
              <span className="text-neutral-300 tabular-nums font-semibold">{formatBytes(item.originalSize)}</span>
            </div>
            <ArrowRight className="w-4 h-4 text-neutral-600" />
            <div>
              <span className="text-neutral-500 block text-[10px] uppercase tracking-wider font-sans">Compressed Size</span>
              <span className="text-emerald-400 tabular-nums font-semibold">
                {item.compressedSize ? formatBytes(item.compressedSize) : '—'}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[10px] uppercase tracking-wider font-sans">Reduction</span>
              <span className="text-emerald-400 tabular-nums font-semibold">
                -{item.savingsPercent}%
              </span>
            </div>
          </div>

          {isMedia && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setViewMode('split')}
                className={`p-1.5 rounded text-xs flex items-center gap-1 ${
                  viewMode === 'split' ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Split className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Split Curtain</span>
              </button>
              <button
                onClick={() => setViewMode('side-by-side')}
                className={`p-1.5 rounded text-xs flex items-center gap-1 ${
                  viewMode === 'side-by-side' ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Side by Side</span>
              </button>
              <div className="h-4 w-px bg-neutral-800 mx-1" />
              <button
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                className="p-1.5 text-neutral-400 hover:text-white"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-neutral-400 tabular-nums w-10 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                className="p-1.5 text-neutral-400 hover:text-white"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Viewport Content */}
        <div className="flex-1 overflow-auto p-6 bg-neutral-950/40 flex items-center justify-center min-h-[360px]">
          {isMedia && origUrl && item.compressedUrl && (
            <div className="w-full flex flex-col items-center justify-center">
              {viewMode === 'split' ? (
                <div className="relative max-w-3xl w-full select-none rounded-xl overflow-hidden border border-neutral-800 bg-neutral-900 shadow-xl">
                  <div
                    className="relative overflow-hidden transition-transform duration-75 origin-center"
                    style={{ transform: `scale(${zoom})` }}
                  >
                    {/* Background: Compressed image */}
                    <img
                      src={item.compressedUrl}
                      alt="Compressed Preview"
                      className="w-full h-auto block max-h-[500px] object-contain"
                    />

                    {/* Foreground: Original image clipped by slider position */}
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                    >
                      <img
                        src={origUrl}
                        alt="Original Preview"
                        className="w-full h-auto block max-h-[500px] object-contain"
                      />
                    </div>

                    {/* Divider line */}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-emerald-400 cursor-ew-resize pointer-events-none"
                      style={{ left: `${sliderPos}%` }}
                    >
                      <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-emerald-400 text-neutral-950 flex items-center justify-center shadow-lg font-bold text-[10px]">
                        ↔
                      </div>
                    </div>
                  </div>

                  {/* Interactive Slider Bar */}
                  <div className="p-3 bg-neutral-900 border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-400">
                    <span className="font-semibold text-neutral-300">Original (Left)</span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={sliderPos}
                      onChange={(e) => setSliderPos(parseInt(e.target.value, 10))}
                      className="w-1/2 accent-emerald-500 cursor-ew-resize"
                    />
                    <span className="font-semibold text-emerald-400">Compressed (Right)</span>
                  </div>
                </div>
              ) : (
                /* Side by Side View */
                <div
                  className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-4xl transition-transform origin-center"
                  style={{ transform: `scale(${zoom})` }}
                >
                  <div className="border border-neutral-800 rounded-xl overflow-hidden bg-neutral-900">
                    <div className="px-3 py-2 bg-neutral-950 text-xs font-semibold text-neutral-300 border-b border-neutral-800 flex justify-between">
                      <span>Original</span>
                      <span className="font-mono tabular-nums text-neutral-400">{formatBytes(item.originalSize)}</span>
                    </div>
                    <img
                      src={origUrl}
                      alt="Original"
                      className="w-full max-h-[420px] object-contain p-2"
                    />
                  </div>
                  <div className="border border-emerald-500/30 rounded-xl overflow-hidden bg-neutral-900">
                    <div className="px-3 py-2 bg-neutral-950 text-xs font-semibold text-emerald-400 border-b border-neutral-800 flex justify-between">
                      <span>Compressed ({item.savingsPercent}% Smaller)</span>
                      <span className="font-mono tabular-nums">{item.compressedSize ? formatBytes(item.compressedSize) : ''}</span>
                    </div>
                    <img
                      src={item.compressedUrl}
                      alt="Compressed"
                      className="w-full max-h-[420px] object-contain p-2"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {isVideo && item.compressedUrl && origUrl && (
            <div className="space-y-4 w-full max-w-4xl">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
                <div className="border border-neutral-800 rounded-xl overflow-hidden bg-neutral-900">
                  <div className="px-3 py-2 bg-neutral-950 text-xs font-semibold text-neutral-300 border-b border-neutral-800 flex justify-between">
                    <span>Source Video</span>
                    <span className="font-mono tabular-nums text-neutral-400">
                      {formatBytes(item.originalSize)}
                      {item.stats?.resolutionBefore ? ` · ${item.stats.resolutionBefore}` : ''}
                    </span>
                  </div>
                  <video src={origUrl} controls playsInline preload="metadata" className="w-full max-h-[380px] bg-black" />
                </div>
                <div className="border border-emerald-500/30 rounded-xl overflow-hidden bg-neutral-900">
                  <div className="px-3 py-2 bg-neutral-950 text-xs font-semibold text-emerald-400 border-b border-neutral-800 flex justify-between">
                    <span>Compressed (-{item.savingsPercent}%)</span>
                    <span className="font-mono tabular-nums">
                      {formatBytes(item.compressedSize!)}
                      {item.stats?.resolutionAfter ? ` · ${item.stats.resolutionAfter}` : ''}
                    </span>
                  </div>
                  <video src={item.compressedUrl} controls playsInline preload="metadata" className="w-full max-h-[380px] bg-black" />
                </div>
              </div>
              {item.stats?.details && (
                <p className="text-center text-xs text-neutral-400 font-mono">
                  {item.stats.details}
                </p>
              )}
            </div>
          )}

          {!isMedia && !isVideo && (
            <div className="max-w-xl text-center py-8">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-bold text-white mb-2">
                Document Structure Optimized
              </h4>
              <p className="text-xs text-neutral-400 mb-6 leading-relaxed">
                {item.stats?.details || 'All internal uncompressed streams, metadata, and embedded media assets have been compacted using maximum Deflate Level 9 compression.'}
              </p>

              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 text-xs font-mono text-left space-y-2">
                <div className="flex justify-between text-neutral-400">
                  <span>File Format:</span>
                  <span className="text-neutral-200">{item.name.split('.').pop()?.toUpperCase()} Document</span>
                </div>
                <div className="flex justify-between text-neutral-400">
                  <span>Original Size:</span>
                  <span className="text-neutral-200">{formatBytes(item.originalSize)}</span>
                </div>
                <div className="flex justify-between text-neutral-400">
                  <span>Final Size:</span>
                  <span className="text-emerald-400">{item.compressedSize ? formatBytes(item.compressedSize) : ''}</span>
                </div>
                <div className="flex justify-between text-neutral-400">
                  <span>Space Saved:</span>
                  <span className="text-emerald-400 font-semibold">
                    {item.compressedSize ? formatBytes(item.originalSize - item.compressedSize) : ''} (-{item.savingsPercent}%)
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="px-6 py-3 border-t border-neutral-800 bg-neutral-950 flex items-center justify-between text-xs text-neutral-500">
          <span>Processed 100% in local browser memory</span>
          <span className="text-emerald-400 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" /> High Fidelity Preserved
          </span>
        </div>
      </div>
    </div>
  );
};
