import React from 'react';
import {
  Presentation,
  FileText,
  Image as ImageIcon,
  Video,
  FileSpreadsheet,
  File as FileIcon,
  Download,
  Eye,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { FileItem, FileTypeCategory } from '../types/compressor';
import { formatBytes, downloadBlob } from '../lib/utils';

interface BatchQueueProps {
  items: FileItem[];
  isCompressing: boolean;
  onCompressAll: () => void;
  onCompressSingle: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onInspectItem: (item: FileItem) => void;
  onDownloadAllZip: () => void;
}

export const BatchQueue: React.FC<BatchQueueProps> = ({
  items,
  isCompressing,
  onCompressAll,
  onCompressSingle,
  onRemoveItem,
  onInspectItem,
  onDownloadAllZip,
}) => {
  if (items.length === 0) {
    return null;
  }

  const totalOriginal = items.reduce((acc, i) => acc + i.originalSize, 0);
  const completedItems = items.filter((i) => i.status === 'completed' && i.compressedSize);
  const totalCompressed = completedItems.reduce((acc, i) => acc + (i.compressedSize || 0), 0);
  const completedOriginal = completedItems.reduce((acc, i) => acc + i.originalSize, 0);
  const totalSaved = Math.max(0, completedOriginal - totalCompressed);
  const overallPercent =
    completedOriginal > 0 ? Math.round((totalSaved / completedOriginal) * 100) : 0;

  const pendingCount = items.filter((i) => i.status === 'idle').length;

  const renderFileIcon = (cat: FileTypeCategory) => {
    switch (cat) {
      case 'presentation':
        return <Presentation className="w-4 h-4 text-amber-accent" />;
      case 'pdf':
        return <FileText className="w-4 h-4 text-red-accent" />;
      case 'document':
        return <FileSpreadsheet className="w-4 h-4 text-sky-accent" />;
      case 'image':
        return <ImageIcon className="w-4 h-4 text-accent" />;
      case 'video':
        return <Video className="w-4 h-4 text-violet-accent" />;
      default:
        return <FileIcon className="w-4 h-4 text-ink-muted" />;
    }
  };

  return (
    <div id="queue-section" className="w-full mt-5">
      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <div className="p-3.5 bg-surface border border-border-subtle rounded-xl">
          <span className="text-[11px] text-ink-muted block mb-0.5">Added</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold font-mono tabular-nums text-ink">
              {items.length} {items.length === 1 ? 'file' : 'files'}
            </span>
            <span className="text-[11px] text-ink-muted">
              ({formatBytes(totalOriginal)})
            </span>
          </div>
        </div>

        <div className="p-3.5 bg-surface border border-border-subtle rounded-xl">
          <span className="text-[11px] text-ink-muted block mb-0.5">New Size</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold font-mono tabular-nums text-accent">
              {completedItems.length > 0 ? formatBytes(totalCompressed) : '—'}
            </span>
            <span className="text-[11px] text-ink-muted">
              {completedItems.length}/{items.length} ready
            </span>
          </div>
        </div>

        <div className="p-3.5 bg-surface border border-border-subtle rounded-xl">
          <span className="text-[11px] text-ink-muted block mb-0.5">Space Saved</span>
          <span className="text-base font-bold font-mono tabular-nums text-accent">
            {completedItems.length > 0 ? `-${formatBytes(totalSaved)}` : '0 B'}
          </span>
        </div>

        <div className="p-3.5 bg-surface border border-border-subtle rounded-xl">
          <span className="text-[11px] text-ink-muted block mb-0.5">Reduction</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold font-mono tabular-nums text-accent">
              {completedItems.length > 0 ? `${overallPercent}%` : '—'}
            </span>
            {completedItems.length > 0 && (
              <span className="text-[11px] text-ink-muted">smaller</span>
            )}
          </div>
        </div>
      </div>

      {/* Action Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-3 px-0.5">
        <div className="flex items-center gap-2.5">
          <h3 className="text-sm font-semibold text-ink">Your Files</h3>
          <span className="text-xs text-ink-muted">
            {completedItems.length} done · {pendingCount} waiting
          </span>
        </div>

        <div className="flex items-center gap-2">
          {pendingCount > 0 && (
            <button
              type="button"
              disabled={isCompressing}
              onClick={onCompressAll}
              className="px-4 py-2 text-xs font-semibold text-on-accent bg-accent hover:bg-accent-hover rounded-xl transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {isCompressing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Working...
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Shrink All ({pendingCount})
                </>
              )}
            </button>
          )}

          {completedItems.length > 0 && (
            <button
              type="button"
              onClick={onDownloadAllZip}
              className="px-3.5 py-2 text-xs font-medium text-ink bg-elevated-2 hover:bg-active border border-border-strong rounded-xl transition-colors flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-accent" />
              {completedItems.length === 1 ? 'Download File' : 'Download ZIP'}
            </button>
          )}
        </div>
      </div>

      {/* File List */}
      <div className="border border-border-subtle rounded-2xl overflow-hidden bg-surface/80">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border-subtle bg-surface-alt text-ink-muted font-medium">
                <th className="py-3 px-4">File</th>
                <th className="py-3 px-3 text-right">Before</th>
                <th className="py-3 px-3 text-right">After</th>
                <th className="py-3 px-3 text-right">Saved</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26231F]">
              {items.map((item) => {
                const hasCompressed = item.status === 'completed' && item.compressedSize;

                return (
                  <tr
                    key={item.id}
                    className="hover:bg-surface-alt/70 transition-colors group"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5 max-w-xs sm:max-w-sm">
                        <div className="shrink-0 p-1.5 rounded-lg bg-canvas border border-border-subtle">
                          {renderFileIcon(item.typeCategory)}
                        </div>
                        <div className="truncate">
                          <span
                            className="font-medium text-ink block truncate"
                            title={item.name}
                          >
                            {item.name}
                          </span>
                          <span className="text-[11px] text-ink-subtle capitalize">
                            {item.typeCategory}
                            {item.stats?.details ? ` · ${item.stats.details}` : ''}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums text-ink-secondary whitespace-nowrap">
                      {formatBytes(item.originalSize)}
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {hasCompressed ? (
                        <span className="text-accent font-semibold">
                          {formatBytes(item.compressedSize!)}
                        </span>
                      ) : (
                        <span className="text-ink-faint">—</span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {hasCompressed ? (
                        <span className="inline-flex items-center gap-1 text-accent bg-accent/10 px-2 py-0.5 rounded-md font-medium">
                          {(item.savingsPercent ?? 0) > 0 ? `-${item.savingsPercent}%` : '0%'}
                        </span>
                      ) : (
                        <span className="text-ink-faint">—</span>
                      )}
                    </td>

                    <td className="py-3 px-4 min-w-[170px]">
                      {item.status === 'idle' && (
                        <span className="text-ink-muted flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#6E675F]" />
                          Waiting
                        </span>
                      )}

                      {item.status === 'compressing' && (
                        <div className="w-full">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-secondary mb-1">
                            <span
                              className="flex items-center gap-1 text-accent truncate max-w-[190px]"
                              title={item.statusText}
                            >
                              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                              <span className="truncate">{item.statusText || 'Shrinking...'}</span>
                            </span>
                            <span className="font-mono tabular-nums shrink-0">
                              {item.progress}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-elevated rounded-full overflow-hidden">
                            <div
                              className="h-full bg-accent transition-all duration-150"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {item.status === 'completed' && (
                        <div className="flex items-center gap-1.5 text-ink-secondary">
                          <CheckCircle2 className="w-3.5 h-3.5 text-accent shrink-0" />
                          <span>Done</span>
                          {item.durationMs && (
                            <span className="text-ink-subtle font-mono text-[11px]">
                              · {item.durationMs < 1000 ? `${item.durationMs}ms` : `${(item.durationMs / 1000).toFixed(1)}s`}
                            </span>
                          )}
                        </div>
                      )}

                      {item.status === 'error' && (
                        <div
                          className="flex items-center gap-1.5 text-red-accent text-[11px]"
                          title={item.error}
                        >
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate max-w-[150px]">
                            {item.error || 'Could not process'}
                          </span>
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        {item.status === 'idle' && (
                          <button
                            type="button"
                            disabled={isCompressing}
                            onClick={() => onCompressSingle(item.id)}
                            className="px-2.5 py-1 text-xs rounded-lg bg-elevated-2 hover:bg-active text-ink transition-colors border border-border-strong"
                          >
                            Shrink
                          </button>
                        )}

                        {item.status === 'completed' && (
                          <>
                            <button
                              type="button"
                              disabled={isCompressing}
                              onClick={() => onCompressSingle(item.id)}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-elevated-2 transition-colors disabled:opacity-40"
                              title="Re-run with current settings"
                              aria-label="Re-run"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onInspectItem(item)}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-elevated-2 transition-colors"
                              title="Compare before & after"
                              aria-label="Compare quality"
                            >
                              <Eye className="w-4 h-4 text-accent" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (item.compressedBlob && item.compressedName) {
                                  downloadBlob(item.compressedBlob, item.compressedName);
                                }
                              }}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-elevated-2 transition-colors"
                              title="Download file"
                              aria-label="Download"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </>
                        )}

                        {item.status === 'error' && (
                          <button
                            type="button"
                            onClick={() => onCompressSingle(item.id)}
                            className="px-2.5 py-1 text-xs rounded-lg bg-elevated-2 hover:bg-active text-ink-secondary transition-colors"
                          >
                            Retry
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isCompressing && item.status === 'compressing'}
                          onClick={() => onRemoveItem(item.id)}
                          className="p-1.5 rounded-lg text-[#7B736A] hover:text-red-accent hover:bg-elevated-2 transition-colors disabled:opacity-30"
                          title="Remove"
                          aria-label="Remove"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
