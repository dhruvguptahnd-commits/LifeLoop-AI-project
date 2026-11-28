import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, ChevronUp, Copy, FileSearch, Loader2, Sparkles, Wand2, X } from 'lucide-react';
import type { FileAnalysisResult } from '@/types';
import { formatCurrency } from '@/lib/utils';

interface FileAnalysisPanelProps {
  analyzing: boolean;
  analysis: FileAnalysisResult | null;
  currency?: string;
  onApplyToForm?: (analysis: FileAnalysisResult) => void;
  applyLabel?: string;
  onCreateBill?: (analysis: FileAnalysisResult) => void;
  onDismiss?: () => void;
}

export function FileAnalysisPanel({
  analyzing,
  analysis,
  currency = 'USD',
  onApplyToForm,
  applyLabel = 'Auto-Fill Fields',
  onCreateBill,
  onDismiss,
}: FileAnalysisPanelProps) {
  const [showRawText, setShowRawText] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!analyzing && !analysis) return null;

  const handleCopy = async () => {
    if (!analysis?.extractedText) return;
    try {
      await navigator.clipboard.writeText(analysis.extractedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <AnimatePresence mode="wait">
      {analyzing ? (
        <motion.div
          key="analyzing"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          className="p-3.5 rounded-2xl bg-ll-bg-2/80 border border-ll-electric/40 flex items-center gap-3"
        >
          <Loader2 className="w-4 h-4 animate-spin text-ll-primary-accessible shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ll-navy">Extracting &amp; analyzing file content...</p>
            <p className="text-[11px] text-ll-muted">Reading PDF, DOCX, text, or receipt details automatically</p>
          </div>
        </motion.div>
      ) : analysis ? (
        <motion.div
          key={`result-${analysis.fileName}`}
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22 }}
          className="p-4 rounded-2xl bg-ll-bg-2/85 border border-ll-electric/45 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-electric-gradient text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="text-xs font-bold text-ll-navy truncate">File Analysis: {analysis.fileName}</p>
                  <span className="px-2 py-0.5 rounded-full bg-ll-surface-elevated border border-ll-border text-[10px] font-semibold uppercase text-ll-primary-accessible">
                    {analysis.documentType}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-ll-surface-elevated border border-ll-border text-[10px] font-mono text-ll-muted">
                    {analysis.source === 'ai' ? 'AI Extracted' : 'Auto Extracted'}
                  </span>
                </div>
              </div>
            </div>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Close analysis"
                className="p-1 rounded-lg text-ll-muted hover:text-ll-navy"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <p className="text-xs text-ll-navy leading-relaxed">{analysis.summary}</p>

          {(analysis.suggestedTitle ||
            analysis.suggestedAmount !== null && analysis.suggestedAmount !== undefined ||
            analysis.suggestedCategory ||
            analysis.suggestedBillDate ||
            analysis.suggestedDueDate) && (
            <div className="flex flex-wrap gap-1.5">
              {analysis.suggestedTitle && (
                <span className="px-2.5 py-1 rounded-lg bg-ll-surface-elevated border border-ll-border text-[11px] text-ll-navy">
                  <strong>Title:</strong> {analysis.suggestedTitle}
                </span>
              )}
              {typeof analysis.suggestedAmount === 'number' && !Number.isNaN(analysis.suggestedAmount) && (
                <span className="px-2.5 py-1 rounded-lg bg-ll-surface-elevated border border-ll-border text-[11px] font-mono text-ll-primary-accessible font-semibold">
                  Amount: {formatCurrency(analysis.suggestedAmount, currency)}
                </span>
              )}
              {analysis.suggestedCategory && (
                <span className="px-2.5 py-1 rounded-lg bg-ll-surface-elevated border border-ll-border text-[11px] text-ll-navy">
                  <strong>Category:</strong> {analysis.suggestedCategory}
                </span>
              )}
              {analysis.suggestedBillDate && (
                <span className="px-2.5 py-1 rounded-lg bg-ll-surface-elevated border border-ll-border text-[11px] font-mono text-ll-muted">
                  Date: {analysis.suggestedBillDate}
                </span>
              )}
              {analysis.suggestedDueDate && (
                <span className="px-2.5 py-1 rounded-lg bg-ll-surface-elevated border border-ll-border text-[11px] font-mono text-ll-warning">
                  Due: {analysis.suggestedDueDate}
                </span>
              )}
            </div>
          )}

          {analysis.keyPoints.length > 0 && (
            <ul className="space-y-1 text-xs text-ll-muted list-disc pl-4">
              {analysis.keyPoints.slice(0, 5).map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {onApplyToForm && (
                <button
                  type="button"
                  onClick={() => onApplyToForm(analysis)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ll-btn-primary text-xs font-semibold"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{applyLabel}</span>
                </button>
              )}
              {onCreateBill && (
                <button
                  type="button"
                  onClick={() => onCreateBill(analysis)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ll-btn-primary text-xs font-semibold"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Create Bill from File</span>
                </button>
              )}
            </div>

            {analysis.extractedText && (
              <button
                type="button"
                onClick={() => setShowRawText((s) => !s)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-ll-surface-elevated border border-ll-border text-[11px] font-semibold text-ll-navy hover:border-ll-electric"
              >
                <FileSearch className="w-3 h-3 text-ll-primary-accessible" />
                <span>{showRawText ? 'Hide Extracted Text' : 'View Extracted Text'}</span>
                {showRawText ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            )}
          </div>

          {showRawText && analysis.extractedText && (
            <div className="relative rounded-xl bg-ll-surface-elevated border border-ll-border p-3">
              <button
                type="button"
                onClick={handleCopy}
                className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-ll-bg-2 border border-ll-border text-[10px] font-semibold text-ll-navy hover:border-ll-electric"
              >
                {copied ? <Check className="w-3 h-3 text-ll-success" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <pre className="text-[11px] font-mono text-ll-navy whitespace-pre-wrap break-words max-h-44 overflow-y-auto pr-14">
                {analysis.extractedText}
              </pre>
            </div>
          )}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
