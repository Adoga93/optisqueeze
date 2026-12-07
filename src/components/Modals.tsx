import React from 'react';
import {
  X,
  ShieldCheck,
  Cpu,
  Presentation,
  FileText,
  Image as ImageIcon,
  Video,
  FileSpreadsheet,
  Lock,
  Layers,
  Sparkles,
} from 'lucide-react';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CompressionGuideModal: React.FC<GuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between bg-neutral-950/60">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">
              How OptiSqueeze Minimizes File Size
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6 text-xs text-neutral-300 leading-relaxed">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* PPTX & DOCX */}
            <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
              <div className="flex items-center gap-2 text-amber-400 font-semibold text-sm">
                <Presentation className="w-4 h-4" />
                <span>PowerPoint & Word Documents</span>
              </div>
              <p className="text-neutral-400">
                Over 85% of a PPTX or DOCX file size is raw, uncompressed 4K camera photos and screenshots in the <code className="text-neutral-200 font-mono">ppt/media/</code> archive.
              </p>
              <p className="text-neutral-400">
                OptiSqueeze inspects the OpenXML ZIP package, resamples embedded oversized images to clean presentation dimensions (1080p/720p), removes unneeded thumbnail caches, and recompresses the entire container with <strong>maximum Deflate Level 9</strong>.
              </p>
            </div>

            {/* PDF */}
            <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
              <div className="flex items-center gap-2 text-rose-400 font-semibold text-sm">
                <FileText className="w-4 h-4" />
                <span>PDF Documents</span>
              </div>
              <p className="text-neutral-400">
                PDFs created in Acrobat or Word contain extensive metadata, redundant font descriptions, and uncompressed cross-reference (XRef) tables.
              </p>
              <p className="text-neutral-400">
                OptiSqueeze converts traditional PDF 1.4 objects into unified <strong>Object Streams (PDF 1.5+)</strong>, purges unreferenced dictionary overhead, and strips verbose creation headers.
              </p>
            </div>

            {/* Images */}
            <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                <ImageIcon className="w-4 h-4" />
                <span>Images (PNG, JPG, WebP, SVG)</span>
              </div>
              <p className="text-neutral-400">
                High-end cameras write huge color profile packets (ICC) and EXIF geolocation data into image headers.
              </p>
              <p className="text-neutral-400">
                We utilize multi-step bicubic scaling, perceptual chroma sub-sampling, alpha-channel preservation, and modern WebP quantization to reach up to 90% size reduction with zero visible loss.
              </p>
            </div>

            {/* Videos */}
            <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
              <div className="flex items-center gap-2 text-purple-400 font-semibold text-sm">
                <Video className="w-4 h-4" />
                <span>Videos (MP4, WebM, MOV)</span>
              </div>
              <p className="text-neutral-400">
                Phone videos routinely record at 30-60 Mbps bitrates which are completely unnecessary for messaging or web sharing.
              </p>
              <p className="text-neutral-400">
                Using browser-accelerated hardware transcoding, videos are re-encoded with VP9/H.264 codecs at tuned 1-2.5 Mbps bitrates, slashing 50MB clips down to 5MB while staying crisp.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-neutral-950 border border-emerald-500/20 flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-white text-xs mb-1">
                Why Quality Stays High
              </h4>
              <p className="text-neutral-400 text-xs">
                Unlike primitive tools that introduce blocky compression artifacts or crush contrast, OptiSqueeze targets uncompressed structural bloat, oversized raster dimensions, and metadata packets first. Perceptual quantization is calibrated so that documents remain sharp on retina screens and when printed.
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-3 border-t border-neutral-800 bg-neutral-950 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-neutral-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};

interface PrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacyModal: React.FC<PrivacyModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between bg-neutral-950/60">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">Client-Side Privacy Guarantee</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs text-neutral-300 leading-relaxed">
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
            <Lock className="w-5 h-5 shrink-0" />
            <span className="font-semibold">
              Zero Server Uploads. Zero Cloud Logging. 100% On-Device.
            </span>
          </div>

          <p className="text-neutral-400">
            Many online compression websites upload your confidential PDFs, private business contracts, presentations, and photos to third-party cloud servers where they can be retained or analyzed.
          </p>

          <p className="text-neutral-400">
            <strong>OptiSqueeze works completely differently:</strong> All compression engines run locally inside your browser using the HTML5 Canvas, WebCodecs, and client-side JavaScript binaries. Your files never touch a remote backend.
          </p>

          <ul className="space-y-2 border-t border-neutral-800 pt-3 text-neutral-400">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              GDPR, HIPAA, and corporate NDA compliant
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              Works even when your computer is disconnected from the internet
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              Instant processing speed without waiting for upload / download bandwidth
            </li>
          </ul>
        </div>

        <div className="px-6 py-3 border-t border-neutral-800 bg-neutral-950 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-neutral-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
