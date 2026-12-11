import React from 'react';
import { ShieldCheck, Download, Trash2, Minimize2, Layers, RefreshCw, Sun, Moon, PenTool, Mic } from 'lucide-react';

type WorkspaceMode = 'compress' | 'merge' | 'convert' | 'edit' | 'transcribe';

interface HeaderProps {
  queueCount: number;
  completedCount: number;
  isCompressing: boolean;
  activeMode: WorkspaceMode;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSelectMode: (mode: WorkspaceMode) => void;
  onDownloadAllZip: () => void;
  onClearQueue: () => void;
  onOpenGuide: () => void;
  onOpenPrivacy: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  queueCount,
  completedCount,
  isCompressing,
  activeMode,
  theme,
  onToggleTheme,
  onSelectMode,
  onDownloadAllZip,
  onClearQueue,
  onOpenGuide,
  onOpenPrivacy,
}) => {
  return (
    <header className="w-full border-b border-border-subtle bg-canvas/90 backdrop-blur-md sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectMode('compress')}
          className="flex items-center gap-2.5 shrink-0 group text-left"
        >
          <div className="w-8 h-8 rounded-lg bg-elevated border border-border-strong flex items-center justify-center text-accent group-hover:border-accent/50 transition-colors">
            <Minimize2 className="w-4 h-4" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-bold tracking-tight text-ink whitespace-nowrap">
              OptiSqueeze
            </span>
            <span className="hidden sm:inline text-[11px] font-medium text-ink-muted">
              Local Studio
            </span>
          </div>
        </button>

        {/* Single Unified Mode Switcher */}
        <nav
          aria-label="Workspace modes"
          className="hidden md:flex items-center p-1 bg-surface-alt border border-border-subtle rounded-xl gap-1"
        >
          <button
            type="button"
            onClick={() => onSelectMode('compress')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeMode === 'compress'
                ? 'bg-active text-ink shadow-sm border border-border-active'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Minimize2 className="w-3.5 h-3.5 text-accent" />
            Compress{queueCount > 0 ? ` (${queueCount})` : ''}
          </button>

          <button
            type="button"
            onClick={() => onSelectMode('merge')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeMode === 'merge'
                ? 'bg-active text-ink shadow-sm border border-border-active'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-amber-accent" />
            Merge PDF
          </button>

          <button
            type="button"
            onClick={() => onSelectMode('convert')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeMode === 'convert'
                ? 'bg-active text-ink shadow-sm border border-border-active'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5 text-sky-accent" />
            Convert
          </button>

          <button
            type="button"
            onClick={() => onSelectMode('edit')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeMode === 'edit'
                ? 'bg-active text-ink shadow-sm border border-border-active'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <PenTool className="w-3.5 h-3.5 text-violet-accent" />
            Edit PDF
          </button>

          <button
            type="button"
            onClick={() => onSelectMode('transcribe')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeMode === 'transcribe'
                ? 'bg-active text-ink shadow-sm border border-border-active'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Mic className="w-3.5 h-3.5 text-red-accent" />
            Transcribe
          </button>
        </nav>

        {/* Secondary Links & Contextual Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-ink-soft hover:text-ink transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-accent" />
            100% Offline
          </button>

          <button
            type="button"
            onClick={onOpenGuide}
            className="hidden lg:inline-flex px-2.5 py-1.5 text-xs font-medium text-ink-soft hover:text-ink transition-colors whitespace-nowrap"
          >
            How it works
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            className="p-2 text-ink-muted hover:text-ink hover:bg-elevated border border-transparent hover:border-border-subtle rounded-lg transition-colors"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          {queueCount > 0 && (
            <button
              type="button"
              onClick={onClearQueue}
              disabled={isCompressing}
              title="Clear all files from queue"
              className="p-2 text-ink-muted hover:text-ink hover:bg-elevated rounded-lg transition-colors disabled:opacity-40"
              aria-label="Clear queue"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          {completedCount > 1 ? (
            <button
              type="button"
              onClick={onDownloadAllZip}
              className="px-3.5 py-2 text-xs font-semibold text-on-accent bg-accent hover:bg-accent-hover rounded-lg shadow-sm transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Save ZIP ({completedCount})
            </button>
          ) : (
            <a
              href="#dropzone-area"
              onClick={() => onSelectMode('compress')}
              className="px-3.5 py-2 text-xs font-semibold text-canvas bg-ink hover:opacity-90 rounded-lg shadow-sm transition-opacity whitespace-nowrap inline-flex items-center"
            >
              Add Files
            </a>
          )}
        </div>
      </div>

      {/* Mobile Mode Switcher */}
      <div className="md:hidden border-t border-border-muted px-4 py-2 flex items-center justify-center gap-1 bg-surface-alt">
        <button
          type="button"
          onClick={() => onSelectMode('compress')}
          className={`flex-1 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 ${
            activeMode === 'compress'
              ? 'bg-active text-ink shadow-xs border border-border-active'
              : 'text-ink-muted'
          }`}
        >
          <Minimize2 className="w-3.5 h-3.5 text-accent" />
          Compress
        </button>
        <button
          type="button"
          onClick={() => onSelectMode('merge')}
          className={`flex-1 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 ${
            activeMode === 'merge'
              ? 'bg-active text-ink shadow-xs border border-border-active'
              : 'text-ink-muted'
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-amber-accent" />
          Merge PDF
        </button>
        <button
          type="button"
          onClick={() => onSelectMode('convert')}
          className={`flex-1 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 ${
            activeMode === 'convert'
              ? 'bg-active text-ink shadow-xs border border-border-active'
              : 'text-ink-muted'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5 text-sky-accent" />
          Convert
        </button>
        <button
          type="button"
          onClick={() => onSelectMode('edit')}
          className={`flex-1 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 ${
            activeMode === 'edit'
              ? 'bg-active text-ink shadow-xs border border-border-active'
              : 'text-ink-muted'
          }`}
        >
          <PenTool className="w-3.5 h-3.5 text-violet-accent" />
          Edit PDF
        </button>
        <button
          type="button"
          onClick={() => onSelectMode('transcribe')}
          className={`flex-1 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 ${
            activeMode === 'transcribe'
              ? 'bg-active text-ink shadow-xs border border-border-active'
              : 'text-ink-muted'
          }`}
        >
          <Mic className="w-3.5 h-3.5 text-red-accent" />
          Transcribe
        </button>
      </div>
    </header>
  );
};
