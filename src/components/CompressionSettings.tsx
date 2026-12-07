import React, { useState } from 'react';
import {
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Target,
  Check,
} from 'lucide-react';
import { CompressionOptions, CompressionMode, PRESET_OPTIONS } from '../types/compressor';

interface CompressionSettingsProps {
  options: CompressionOptions;
  onChange: (options: CompressionOptions) => void;
  disabled?: boolean;
}

const MODES: {
  id: CompressionMode;
  title: string;
  subtitle: string;
  badge?: string;
}[] = [
  {
    id: 'balanced',
    title: 'Balanced',
    badge: 'Recommended',
    subtitle: 'Best mix of crisp readability and strong file-size savings.',
  },
  {
    id: 'lossless',
    title: 'High Fidelity',
    subtitle: 'Keeps full resolution and cleans up metadata & PDF structure.',
  },
  {
    id: 'extreme',
    title: 'Maximum Shrink',
    subtitle: 'Resamples heavy pages and slides aggressively for tiny files.',
  },
  {
    id: 'target_size',
    title: 'Fit Under a Limit',
    subtitle: 'Automatically adjusts quality to fit Gmail, Outlook, or WhatsApp.',
  },
];

export const CompressionSettings: React.FC<CompressionSettingsProps> = ({
  options,
  onChange,
  disabled = false,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const handleModeChange = (mode: CompressionMode) => {
    const preset = PRESET_OPTIONS[mode];
    onChange({
      ...options,
      ...preset,
      mode,
    });
  };

  const setTargetPreset = (targetMB: number) => {
    onChange({
      ...options,
      mode: 'target_size',
      targetSizeMB: targetMB,
    });
  };

  return (
    <aside className="w-full bg-surface border border-border-subtle rounded-2xl p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-ink">
          How much should we shrink?
        </h3>
        <p className="text-xs text-ink-muted mt-0.5">
          Pick a preset—you can always re-run a file if you want it smaller.
        </p>
      </div>

      {/* Tactile Vertical Mode Cards */}
      <div className="space-y-2">
        {MODES.map((m) => {
          const active = options.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              disabled={disabled}
              onClick={() => handleModeChange(m.id)}
              className={`w-full text-left p-3 rounded-xl border transition-all flex items-start justify-between gap-3 disabled:opacity-50 ${
                active
                  ? 'bg-elevated-2 border-accent/60 shadow-sm'
                  : 'bg-surface-alt/70 border-border-subtle hover:border-border-active hover:bg-[#1F1C19]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      active ? 'text-ink' : 'text-ink-secondary'
                    }`}
                  >
                    {m.title}
                  </span>
                  {m.badge && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-accent/15 text-accent">
                      {m.badge}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-ink-muted mt-0.5 leading-relaxed">
                  {m.subtitle}
                </p>
              </div>
              <div
                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                  active
                    ? 'bg-accent border-accent text-on-accent'
                    : 'border-[#443E37]'
                }`}
              >
                {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </div>
            </button>
          );
        })}
      </div>

      {/* Target Size Controls */}
      {options.mode === 'target_size' && (
        <div className="mt-4 pt-4 border-t border-border-subtle space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="target-mb"
              className="text-xs font-medium text-ink-secondary flex items-center gap-1.5"
            >
              <Target className="w-3.5 h-3.5 text-accent" />
              Keep each file under
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="target-mb"
                type="number"
                min="0.1"
                max="500"
                step="0.5"
                value={options.targetSizeMB || 10}
                onChange={(e) =>
                  onChange({
                    ...options,
                    targetSizeMB: parseFloat(e.target.value) || 1,
                  })
                }
                className="w-18 px-2 py-1 bg-canvas border border-border-strong rounded-lg text-xs font-mono text-ink text-right focus:border-accent focus:outline-none"
              />
              <span className="text-xs text-ink-muted">MB</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { label: 'Gmail 25MB', mb: 25 },
              { label: 'Outlook 20MB', mb: 20 },
              { label: 'WhatsApp 16MB', mb: 16 },
              { label: 'Discord 10MB', mb: 10 },
              { label: 'Web 2MB', mb: 2 },
            ].map((preset) => (
              <button
                key={preset.mb}
                type="button"
                onClick={() => setTargetPreset(preset.mb)}
                className={`px-2 py-1 text-[11px] rounded-md border transition-colors ${
                  options.targetSizeMB === preset.mb
                    ? 'border-accent/60 bg-accent/10 text-accent'
                    : 'border-border-subtle bg-surface-alt hover:border-border-active text-ink-soft'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Fine-Tuning Drawer */}
      <div className="mt-4 pt-3.5 border-t border-border-subtle">
        <button
          type="button"
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="w-full flex items-center justify-between text-xs font-medium text-ink-soft hover:text-ink transition-colors"
        >
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Fine-tune settings
          </span>
          {showAdvanced ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>

        {showAdvanced && (
          <div className="mt-3.5 space-y-3 text-xs">
            {/* Quality Slider */}
            <div className="bg-canvas p-3 rounded-xl border border-border-subtle">
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-ink-secondary font-medium">Visual Quality</span>
                <span className="font-mono tabular-nums text-accent">
                  {Math.round(options.quality * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.25"
                max="0.95"
                step="0.02"
                value={options.quality}
                onChange={(e) =>
                  onChange({ ...options, quality: parseFloat(e.target.value) })
                }
                className="w-full accent-[var(--accent-emerald)] cursor-pointer"
              />
              <div className="mt-2.5 pt-2.5 border-t border-border-muted flex justify-between items-center">
                <span className="text-ink-muted">Max Image Width</span>
                <select
                  value={options.maxWidthOrHeight}
                  onChange={(e) =>
                    onChange({
                      ...options,
                      maxWidthOrHeight: parseInt(e.target.value, 10),
                    })
                  }
                  className="bg-surface border border-border-strong rounded-md px-2 py-1 text-ink focus:outline-none text-xs"
                >
                  <option value="3840">4K (3840 px)</option>
                  <option value="1920">Full HD (1920 px)</option>
                  <option value="1280">HD (1280 px)</option>
                  <option value="854">Compact (854 px)</option>
                </select>
              </div>
            </div>

            {/* Video Settings */}
            <div className="bg-canvas p-3 rounded-xl border border-border-subtle space-y-2.5">
              <div className="flex justify-between items-center">
                <span className="text-ink-secondary font-medium">Video Resolution</span>
                <select
                  value={options.videoResolution}
                  onChange={(e) =>
                    onChange({
                      ...options,
                      videoResolution: e.target.value as CompressionOptions['videoResolution'],
                    })
                  }
                  className="bg-surface border border-border-strong rounded-md px-2 py-1 text-ink focus:outline-none text-xs"
                >
                  <option value="original">Original</option>
                  <option value="1080p">1080p</option>
                  <option value="720p">720p</option>
                  <option value="480p">480p</option>
                </select>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-ink-secondary font-medium">Video Bitrate</span>
                <select
                  value={options.videoBitrateKbps}
                  onChange={(e) =>
                    onChange({
                      ...options,
                      videoBitrateKbps: parseInt(e.target.value, 10),
                    })
                  }
                  className="bg-surface border border-border-strong rounded-md px-2 py-1 text-ink focus:outline-none text-xs"
                >
                  <option value="8000">8.0 Mbps</option>
                  <option value="6000">6.0 Mbps</option>
                  <option value="3500">3.5 Mbps</option>
                  <option value="2500">2.5 Mbps</option>
                  <option value="1500">1.5 Mbps</option>
                  <option value="1000">1.0 Mbps</option>
                </select>
              </div>
            </div>

            {/* Checkboxes */}
            <div className="bg-canvas p-3 rounded-xl border border-border-subtle space-y-2">
              <label className="flex items-center gap-2 cursor-pointer text-ink-secondary">
                <input
                  type="checkbox"
                  checked={options.videoPreserveAudio}
                  onChange={(e) =>
                    onChange({ ...options, videoPreserveAudio: e.target.checked })
                  }
                  className="rounded accent-[var(--accent-emerald)]"
                />
                <span>Keep video audio</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-ink-secondary">
                <input
                  type="checkbox"
                  checked={options.convertImagesToWebP}
                  onChange={(e) =>
                    onChange({ ...options, convertImagesToWebP: e.target.checked })
                  }
                  className="rounded accent-[var(--accent-emerald)]"
                />
                <span>Convert photos to WebP</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-ink-secondary">
                <input
                  type="checkbox"
                  checked={options.stripMetadata}
                  onChange={(e) =>
                    onChange({ ...options, stripMetadata: e.target.checked })
                  }
                  className="rounded accent-[var(--accent-emerald)]"
                />
                <span>Strip hidden metadata & EXIF</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
