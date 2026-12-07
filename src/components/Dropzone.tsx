import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  Presentation,
  FileText,
  Image as ImageIcon,
  Video,
  FileSpreadsheet,
  Loader2,
  Plus,
} from 'lucide-react';
import {
  createSamplePptx,
  createSamplePdf,
  createSampleImage,
  createSampleDocx,
  createSampleVideo,
} from '../lib/sampleFiles';

interface DropzoneProps {
  onFilesAdded: (files: File[]) => void;
  isProcessing: boolean;
  compact?: boolean;
}

export const Dropzone: React.FC<DropzoneProps> = ({
  onFilesAdded,
  isProcessing,
  compact = false,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [loadingSample, setLoadingSample] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files);
      onFilesAdded(files);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files);
      onFilesAdded(files);
      e.target.value = '';
    }
  };

  const handleLoadSample = async (type: 'pptx' | 'pdf' | 'image' | 'docx' | 'video') => {
    try {
      setLoadingSample(type);
      let file: File;
      if (type === 'pptx') {
        file = await createSamplePptx();
      } else if (type === 'pdf') {
        file = await createSamplePdf();
      } else if (type === 'image') {
        file = await createSampleImage();
      } else if (type === 'docx') {
        file = await createSampleDocx();
      } else {
        file = await createSampleVideo();
      }
      onFilesAdded([file]);
    } catch (err) {
      console.error('Failed to generate sample file:', err);
    } finally {
      setLoadingSample(null);
    }
  };

  return (
    <div id="dropzone-area" className="w-full">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`relative border border-dashed rounded-2xl transition-all duration-200 cursor-pointer group ${
          compact ? 'p-5 sm:p-6' : 'p-8 sm:p-11'
        } ${
          isDragOver
            ? 'border-[#52D1A2] bg-[#52D1A2]/[0.06] scale-[1.003]'
            : 'border-[#38322C] bg-[#1C1A17]/80 hover:border-[#524A41] hover:bg-[#1E1C18]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFileInput}
          accept=".pdf,.pptx,.ppt,.docx,.doc,.xlsx,.png,.jpg,.jpeg,.webp,.avif,.gif,.svg,.mp4,.webm,.mov,.txt,.json,.csv,.md"
        />

        {compact ? (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 text-left">
              <div className="w-10 h-10 rounded-xl bg-[#26231F] border border-[#38322C] flex items-center justify-center text-[#A8A095] group-hover:text-[#52D1A2] group-hover:border-[#52D1A2]/40 transition-colors shrink-0">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#F3EFE8]">
                  Drop more files to add to your batch
                </p>
                <p className="text-xs text-[#9A9287]">
                  PDF, PPTX, DOCX, PNG/JPG/WebP, or MP4/WebM
                </p>
              </div>
            </div>
            <button
              type="button"
              className="px-4 py-2 text-xs font-semibold text-[#141210] bg-[#F3EFE8] hover:bg-white rounded-lg transition-colors shrink-0"
            >
              Choose Files
            </button>
          </div>
        ) : (
          <div className="max-w-lg mx-auto flex flex-col items-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#26231F] border border-[#38322C] flex items-center justify-center text-[#B6AEA2] group-hover:text-[#52D1A2] group-hover:border-[#52D1A2]/40 group-hover:scale-105 transition-all mb-4">
              <UploadCloud className="w-6 h-6" />
            </div>

            <h2 className="text-lg sm:text-xl font-semibold text-[#F3EFE8] tracking-tight mb-1.5">
              Drop your files here, or browse
            </h2>

            <p className="text-xs sm:text-sm text-[#9A9287] mb-6 leading-relaxed">
              Works with heavy PowerPoints, scanned PDFs, Word docs, photos, and short videos.
            </p>

            <button
              type="button"
              className="px-5 py-2.5 text-xs font-semibold text-[#141210] bg-[#52D1A2] hover:bg-[#6BE0B4] rounded-xl shadow-sm transition-all"
            >
              Select Files from Device
            </button>

            <div className="mt-7 pt-5 border-t border-[#2C2824] w-full flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] text-[#9A9287]">
              <span className="flex items-center gap-1.5">
                <Presentation className="w-3.5 h-3.5 text-[#F5B971]" /> PPTX
              </span>
              <span aria-hidden="true" className="text-[#3C3731]">·</span>
              <span className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#F28B82]" /> PDF
              </span>
              <span aria-hidden="true" className="text-[#3C3731]">·</span>
              <span className="flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#7DD3FC]" /> DOCX
              </span>
              <span aria-hidden="true" className="text-[#3C3731]">·</span>
              <span className="flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#52D1A2]" /> Images
              </span>
              <span aria-hidden="true" className="text-[#3C3731]">·</span>
              <span className="flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5 text-[#C4B5FD]" /> Video
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Quiet Sample Strip */}
      {!compact && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-xs text-[#8D857B]">
          <span>No file handy? Test with a sample:</span>
          {(
            [
              { id: 'pdf', label: 'PDF' },
              { id: 'pptx', label: 'PowerPoint' },
              { id: 'docx', label: 'Word Doc' },
              { id: 'image', label: '4K Photo' },
              { id: 'video', label: 'Video' },
            ] as const
          ).map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={isProcessing || loadingSample !== null}
              onClick={(e) => {
                e.stopPropagation();
                handleLoadSample(sample.id);
              }}
              className="px-2.5 py-1 rounded-md bg-[#1C1A17] hover:bg-[#26231F] text-[#C8C0B4] border border-[#2C2824] transition-colors disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              {loadingSample === sample.id && (
                <Loader2 className="w-3 h-3 animate-spin text-[#52D1A2]" />
              )}
              {sample.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
