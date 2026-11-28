import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, FileText, Loader2, Paperclip, Trash2, UploadCloud } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AttachmentMeta } from '@/types';

interface FileAttachmentFieldProps {
  label?: string;
  value: AttachmentMeta | null;
  onSelectFile: (file: File) => Promise<void>;
  onOpenFile?: () => Promise<void>;
  onRemoveFile: () => Promise<void>;
  accept?: string;
  hint?: string;
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function FileAttachmentField({
  label = 'Attachment (optional)',
  value,
  onSelectFile,
  onOpenFile,
  onRemoveFile,
  accept,
  hint = 'Any file (PDF, image, CSV, Excel, Word, ZIP) up to 5 MB',
}: FileAttachmentFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const handleFile = async (file?: File | null) => {
    if (!file || busy) return;
    setBusy(true);
    try {
      await onSelectFile(file);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-ll-navy">{label}</label>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      <AnimatePresence mode="wait">
      {value?.attachment_name ? (
        <motion.div
          key="file-pill"
          initial={{ opacity: 0, scale: 0.95, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: -4 }}
          transition={{ duration: 0.2 }}
          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-ll-bg-2/80 border border-ll-border"
        >
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-ll-primary-accessible shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ll-navy truncate">{value.attachment_name}</p>
              {value.attachment_size ? (
                <p className="font-mono text-[11px] text-ll-muted">{formatFileSize(value.attachment_size)}</p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onOpenFile && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onOpenFile();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-ll-surface-elevated border border-ll-border text-[11px] font-semibold text-ll-primary-accessible hover:border-ll-electric"
              >
                <ExternalLink className="w-3 h-3" />
                View
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-ll-muted hover:text-ll-navy hover:bg-ll-surface-elevated"
            >
              Replace
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onRemoveFile();
                } finally {
                  setBusy(false);
                }
              }}
              aria-label="Remove attachment"
              className="p-1.5 rounded-lg text-ll-muted hover:text-ll-danger hover:bg-[var(--ll-danger-bg)]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      ) : (
        <motion.button
          key="drop-zone"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 4 }}
          transition={{ duration: 0.2 }}
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            void handleFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            'w-full flex items-center justify-center gap-2.5 px-3 py-3 rounded-xl border border-dashed text-xs transition-colors',
            dragActive
              ? 'border-ll-electric bg-ll-bg-2 text-ll-primary-accessible'
              : 'border-ll-border bg-ll-bg-2/40 text-ll-muted hover:border-ll-electric hover:text-ll-navy',
          )}
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-ll-primary-accessible" />
              <span className="font-semibold text-ll-navy">Uploading file...</span>
            </>
          ) : (
            <>
              {dragActive ? (
                <UploadCloud className="w-4 h-4 text-ll-primary-accessible" />
              ) : (
                <Paperclip className="w-4 h-4 text-ll-primary-accessible" />
              )}
              <span>
                <strong className="text-ll-navy">Upload file</strong> or drag &amp; drop · {hint}
              </span>
            </>
          )}
        </motion.button>
      )}
      </AnimatePresence>
    </div>
  );
}
