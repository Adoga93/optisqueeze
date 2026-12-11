import React, { useState, useCallback, useEffect } from 'react';
import JSZip from 'jszip';
import {
  FileItem,
  CompressionOptions,
  DEFAULT_COMPRESSION_OPTIONS,
} from './types/compressor';
import { getFileCategory, downloadBlob } from './lib/utils';
import { processFileCompression } from './lib/compressors';
import { Header } from './components/Header';
import { Dropzone } from './components/Dropzone';
import { CompressionSettings } from './components/CompressionSettings';
import { BatchQueue } from './components/BatchQueue';
import { ConverterStudio } from './components/ConverterStudio';
import { PdfMergerStudio } from './components/PdfMergerStudio';
import { PdfEditorStudio } from './components/PdfEditorStudio';
import { TranscribeStudio } from './components/TranscribeStudio';
import { ComparisonModal } from './components/ComparisonModal';
import { CompressionGuideModal, PrivacyModal } from './components/Modals';
import { ShieldCheck, Info } from 'lucide-react';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('optisqueeze-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [workspaceTab, setWorkspaceTab] = useState<'compress' | 'merge' | 'convert' | 'edit' | 'transcribe'>('compress');
  const [items, setItems] = useState<FileItem[]>([]);
  const [options, setOptions] = useState<CompressionOptions>(DEFAULT_COMPRESSION_OPTIONS);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [inspectingItem, setInspectingItem] = useState<FileItem | null>(null);
  const [showGuide, setShowGuide] = useState<boolean>(false);
  const [showPrivacy, setShowPrivacy] = useState<boolean>(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('optisqueeze-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const handleFilesAdded = useCallback(async (files: File[]) => {
    const newItems: FileItem[] = files.map((file) => {
      const id = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const category = getFileCategory(file);

      let previewUrl: string | undefined = undefined;
      if (category === 'image') {
        previewUrl = URL.createObjectURL(file);
      }

      return {
        id,
        file,
        name: file.name,
        originalSize: file.size,
        typeCategory: category,
        mimeType: file.type,
        previewUrl,
        status: 'idle',
        progress: 0,
      };
    });

    setItems((prev) => [...prev, ...newItems]);
  }, []);

  const compressSingleItem = async (id: string) => {
    const targetItem = items.find((i) => i.id === id);
    if (!targetItem) return;

    if (targetItem.compressedUrl) {
      URL.revokeObjectURL(targetItem.compressedUrl);
    }

    setIsCompressing(true);
    setItems((prev) =>
      prev.map((i) =>
        i.id === id
          ? { ...i, status: 'compressing', progress: 5, statusText: 'Starting...', error: undefined }
          : i
      )
    );

    const updateProgress = (percent: number, statusText?: string) => {
      setItems((prev) =>
        prev.map((i) =>
          i.id === id ? { ...i, progress: percent, ...(statusText ? { statusText } : {}) } : i
        )
      );
    };

    const result = await processFileCompression(targetItem, options, updateProgress);

    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, ...result, statusText: undefined } : i))
    );
    setIsCompressing(false);
  };

  const handleCompressAll = async () => {
    if (isCompressing) return;
    setIsCompressing(true);

    const pending = items.filter((i) => i.status === 'idle' || i.status === 'error');

    for (const item of pending) {
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id
            ? { ...i, status: 'compressing', progress: 5, statusText: 'Starting...', error: undefined }
            : i
        )
      );

      const updateProgress = (percent: number, statusText?: string) => {
        setItems((prev) =>
          prev.map((i) =>
            i.id === item.id ? { ...i, progress: percent, ...(statusText ? { statusText } : {}) } : i
          )
        );
      };

      const result = await processFileCompression(item, options, updateProgress);

      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, ...result, statusText: undefined } : i))
      );
    }

    setIsCompressing(false);
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const item = prev.find((i) => i.id === id);
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      if (item?.compressedUrl) URL.revokeObjectURL(item.compressedUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const handleClearQueue = () => {
    items.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      if (item.compressedUrl) URL.revokeObjectURL(item.compressedUrl);
    });
    setItems([]);
  };

  const handleDownloadAllZip = async () => {
    const completed = items.filter((i) => i.status === 'completed' && i.compressedBlob);
    if (completed.length === 0) return;

    if (completed.length === 1 && completed[0].compressedBlob && completed[0].compressedName) {
      downloadBlob(completed[0].compressedBlob, completed[0].compressedName);
      return;
    }

    const zip = new JSZip();
    completed.forEach((item) => {
      if (item.compressedBlob && item.compressedName) {
        zip.file(item.compressedName, item.compressedBlob);
      }
    });

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    downloadBlob(zipBlob, `OptiSqueeze_Archive_${timestamp}.zip`);
  };

  const completedCount = items.filter((i) => i.status === 'completed').length;

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink transition-colors duration-150">
      <Header
        queueCount={items.length}
        completedCount={completedCount}
        isCompressing={isCompressing}
        activeMode={workspaceTab}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSelectMode={setWorkspaceTab}
        onDownloadAllZip={handleDownloadAllZip}
        onClearQueue={handleClearQueue}
        onOpenGuide={() => setShowGuide(true)}
        onOpenPrivacy={() => setShowPrivacy(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10">
        {workspaceTab === 'compress' ? (
          <>
            {/* Calm, Human Editorial Intro */}
            <div className="max-w-2xl mb-8">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Private by design · Everything stays on your device</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink leading-tight">
                Smaller files,{' '}
                <span className="font-editorial italic font-normal text-ink-secondary text-[1.08em]">
                  without the upload wait.
                </span>
              </h1>
              <p className="text-sm text-ink-soft mt-2 leading-relaxed">
                Shrink heavy PowerPoints, image-heavy PDFs, photos, and clips right in your browser. No file size caps, no account required.
              </p>
            </div>

            {/* 2-Column Studio Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 min-w-0">
                <Dropzone
                  onFilesAdded={handleFilesAdded}
                  isProcessing={isCompressing}
                  compact={items.length > 0}
                />

                <BatchQueue
                  items={items}
                  isCompressing={isCompressing}
                  onCompressAll={handleCompressAll}
                  onCompressSingle={compressSingleItem}
                  onRemoveItem={handleRemoveItem}
                  onInspectItem={(item) => setInspectingItem(item)}
                  onDownloadAllZip={handleDownloadAllZip}
                />

                {items.length === 0 && (
                  <section className="mt-8 pt-6 border-t border-border-subtle">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                        What happens under the hood
                      </h2>
                      <button
                        type="button"
                        onClick={() => setShowGuide(true)}
                        className="text-xs text-accent hover:text-accent-hover font-medium flex items-center gap-1"
                      >
                        <Info className="w-3.5 h-3.5" />
                        Technical details
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                      <div className="p-4 bg-surface border border-border-subtle rounded-xl shadow-xs">
                        <span className="text-red-accent font-semibold block mb-1">
                          Image-heavy PDFs
                        </span>
                        <p className="text-ink-muted leading-relaxed">
                          Compacts PDF streams first, then automatically resamples bloated scanned or slide pages when needed.
                        </p>
                      </div>

                      <div className="p-4 bg-surface border border-border-subtle rounded-xl shadow-xs">
                        <span className="text-amber-accent font-semibold block mb-1">
                          PowerPoint &amp; Word
                        </span>
                        <p className="text-ink-muted leading-relaxed">
                          Unpacks embedded 4K screenshots inside slides and docs, scales them cleanly, and repacks the file.
                        </p>
                      </div>

                      <div className="p-4 bg-surface border border-border-subtle rounded-xl shadow-xs">
                        <span className="text-accent font-semibold block mb-1">
                          Photos &amp; Media
                        </span>
                        <p className="text-ink-muted leading-relaxed">
                          Strips hidden camera metadata and lets you inspect the before/after side-by-side before saving.
                        </p>
                      </div>
                    </div>
                  </section>
                )}
              </div>

              <div className="lg:col-span-4 lg:sticky lg:top-24">
                <CompressionSettings
                  options={options}
                  onChange={setOptions}
                  disabled={isCompressing}
                />
              </div>
            </div>
          </>
        ) : workspaceTab === 'merge' ? (
          <PdfMergerStudio
            onSendToCompressor={(mergedFile) => {
              handleFilesAdded([mergedFile]);
              setWorkspaceTab('compress');
            }}
          />
        ) : workspaceTab === 'convert' ? (
          <ConverterStudio />
        ) : workspaceTab === 'edit' ? (
          <PdfEditorStudio
            onSendToCompressor={(editedFile) => {
              handleFilesAdded([editedFile]);
              setWorkspaceTab('compress');
            }}
          />
        ) : (
          <TranscribeStudio />
        )}
      </main>

      <ComparisonModal
        item={inspectingItem}
        onClose={() => setInspectingItem(null)}
      />

      <CompressionGuideModal
        isOpen={showGuide}
        onClose={() => setShowGuide(false)}
      />

      <PrivacyModal
        isOpen={showPrivacy}
        onClose={() => setShowPrivacy(false)}
      />

      <footer className="w-full border-t border-border-muted bg-canvas py-6 mt-14 text-xs text-ink-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-ink-secondary">OptiSqueeze</span>
            <span>·</span>
            <span>Runs locally in your browser. Your files never leave your computer.</span>
          </div>

          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setShowPrivacy(true)}
              className="hover:text-ink transition-colors"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="hover:text-ink transition-colors"
            >
              How it works
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
