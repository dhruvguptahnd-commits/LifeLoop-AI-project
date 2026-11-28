import { AnimatePresence, motion } from 'framer-motion';
import { Download, ExternalLink, FileText, X } from 'lucide-react';

export interface PreviewAttachmentState {
  url: string;
  fileName: string;
  mimeType: string;
  textContent?: string;
}

interface AttachmentPreviewModalProps {
  preview: PreviewAttachmentState | null;
  onClose: () => void;
  onDownload: () => void;
}

export function AttachmentPreviewModal({ preview, onClose, onDownload }: AttachmentPreviewModalProps) {
  const isImage = Boolean(preview?.mimeType.startsWith('image/'));
  const isPdf = preview?.mimeType === 'application/pdf';
  const isText = Boolean(preview?.textContent !== undefined);

  return (
    <AnimatePresence>
      {preview && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label={`Preview ${preview.fileName}`}
            className="relative z-10 w-full max-w-3xl max-h-[90vh] flex flex-col ll-glass-card-strong overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-ll-border">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-ll-primary-accessible shrink-0" />
                <h3 className="font-display font-bold text-sm text-ll-navy truncate">{preview.fileName}</h3>
                <span className="hidden sm:inline font-mono text-[11px] text-ll-muted">{preview.mimeType}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onDownload}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-ll-bg-2 border border-ll-border text-xs font-semibold text-ll-navy hover:border-ll-electric"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-ll-bg-2 border border-ll-border text-xs font-semibold text-ll-primary-accessible hover:border-ll-electric"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">New Tab</span>
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close preview"
                  className="p-1.5 rounded-lg text-ll-muted hover:text-ll-navy"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 bg-ll-bg-2/50 flex items-center justify-center min-h-[320px]">
              {isImage ? (
                <img
                  src={preview.url}
                  alt={preview.fileName}
                  className="max-w-full max-h-[72vh] object-contain rounded-xl shadow-md"
                />
              ) : isPdf ? (
                <iframe
                  src={preview.url}
                  title={preview.fileName}
                  className="w-full h-[70vh] rounded-xl border border-ll-border bg-white"
                />
              ) : isText ? (
                <pre className="w-full max-h-[70vh] overflow-auto p-4 rounded-xl bg-ll-surface-elevated border border-ll-border text-xs font-mono text-ll-navy whitespace-pre-wrap break-words">
                  {preview.textContent || '(Empty text file)'}
                </pre>
              ) : (
                <div className="text-center space-y-3 py-8">
                  <FileText className="w-10 h-10 text-ll-primary-accessible mx-auto" />
                  <p className="text-sm font-semibold text-ll-navy">Preview not supported for this binary format</p>
                  <p className="text-xs text-ll-muted">Use Download above to open {preview.fileName} on your device.</p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
