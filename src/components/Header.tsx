import React from 'react';
import { ShieldCheck, Download, Trash2, Minimize2, Layers, RefreshCw } from 'lucide-react';

interface HeaderProps {
  queueCount: number;
  completedCount: number;
  isCompressing: boolean;
  activeMode: 'compress' | 'merge' | 'convert';
  onSelectMode: (mode: 'compress' | 'merge' | 'convert') => void;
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
  onSelectMode,
  onDownloadAllZip,
  onClearQueue,
  onOpenGuide,
  onOpenPrivacy,
}) => {
  return (
    <header className="w-full border-b border-[#2C2824] bg-[#141210]/90 backdrop-blur-md sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectMode('compress')}
          className="flex items-center gap-2.5 shrink-0 group text-left"
        >
          <div className="w-8 h-8 rounded-lg bg-[#23201C] border border-[#38322C] flex items-center justify-center text-[#52D1A2] group-hover:border-[#52D1A2]/50 transition-colors">
            <Minimize2 className="w-4 h-4" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-bold tracking-tight text-[#F3EFE8] whitespace-nowrap">
              OptiSqueeze
            </span>
            <span className="hidden sm:inline text-[11px] font-medium text-[#9A9287]">
              Local Studio
            </span>
          </div>
        </button>

        {/* Single Unified Mode Switcher */}
        <nav
          aria-label="Workspace modes"
          className="hidden md:flex items-center p-1 bg-[#1C1A17] border border-[#2C2824] rounded-xl gap-1"
        >
          <button
            type="button"
            onClick={() => onSelectMode('compress')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeMode === 'compress'
                ? 'bg-[#2A2622] text-[#F3EFE8] shadow-sm border border-[#3C3731]'
                : 'text-[#9A9287] hover:text-[#EAE6DF]'
            }`}
          >
            <Minimize2 className="w-3.5 h-3.5 text-[#52D1A2]" />
            Compress{queueCount > 0 ? ` (${queueCount})` : ''}
          </button>

          <button
            type="button"
            onClick={() => onSelectMode('merge')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeMode === 'merge'
                ? 'bg-[#2A2622] text-[#F3EFE8] shadow-sm border border-[#3C3731]'
                : 'text-[#9A9287] hover:text-[#EAE6DF]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[#F5B971]" />
            Merge PDF
          </button>

          <button
            type="button"
            onClick={() => onSelectMode('convert')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeMode === 'convert'
                ? 'bg-[#2A2622] text-[#F3EFE8] shadow-sm border border-[#3C3731]'
                : 'text-[#9A9287] hover:text-[#EAE6DF]'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#7DD3FC]" />
            Convert
          </button>
        </nav>

        {/* Secondary Links & Contextual Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#A8A095] hover:text-[#F3EFE8] transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#52D1A2]" />
            100% Offline
          </button>

          <button
            type="button"
            onClick={onOpenGuide}
            className="hidden lg:inline-flex px-2.5 py-1.5 text-xs font-medium text-[#A8A095] hover:text-[#F3EFE8] transition-colors whitespace-nowrap"
          >
            How it works
          </button>

          {queueCount > 0 && (
            <button
              type="button"
              onClick={onClearQueue}
              disabled={isCompressing}
              title="Clear all files from queue"
              className="p-2 text-[#9A9287] hover:text-[#F3EFE8] hover:bg-[#23201C] rounded-lg transition-colors disabled:opacity-40"
              aria-label="Clear queue"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          {completedCount > 1 ? (
            <button
              type="button"
              onClick={onDownloadAllZip}
              className="px-3.5 py-2 text-xs font-semibold text-[#141210] bg-[#52D1A2] hover:bg-[#6BE0B4] rounded-lg shadow-sm transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Save ZIP ({completedCount})
            </button>
          ) : (
            <a
              href="#dropzone-area"
              onClick={() => onSelectMode('compress')}
              className="px-3.5 py-2 text-xs font-semibold text-[#141210] bg-[#F3EFE8] hover:bg-white rounded-lg shadow-sm transition-colors whitespace-nowrap inline-flex items-center"
            >
              Add Files
            </a>
          )}
        </div>
      </div>

      {/* Mobile Mode Switcher */}
      <div className="md:hidden border-t border-[#24201C] px-4 py-2 flex items-center justify-center gap-1 bg-[#171512]">
        <button
          type="button"
          onClick={() => onSelectMode('compress')}
          className={`flex-1 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 ${
            activeMode === 'compress'
              ? 'bg-[#2A2622] text-[#F3EFE8]'
              : 'text-[#9A9287]'
          }`}
        >
          <Minimize2 className="w-3.5 h-3.5 text-[#52D1A2]" />
          Compress
        </button>
        <button
          type="button"
          onClick={() => onSelectMode('merge')}
          className={`flex-1 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 ${
            activeMode === 'merge'
              ? 'bg-[#2A2622] text-[#F3EFE8]'
              : 'text-[#9A9287]'
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-[#F5B971]" />
          Merge PDF
        </button>
        <button
          type="button"
          onClick={() => onSelectMode('convert')}
          className={`flex-1 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 ${
            activeMode === 'convert'
              ? 'bg-[#2A2622] text-[#F3EFE8]'
              : 'text-[#9A9287]'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#7DD3FC]" />
          Convert
        </button>
      </div>
    </header>
  );
};
