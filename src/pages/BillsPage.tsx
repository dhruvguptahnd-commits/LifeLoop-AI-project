import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Download, Edit3, FileText, Paperclip, Plus, Receipt, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useWorkspace } from '@/hooks/useWorkspace';
import {
  analyzeExistingAttachment,
  analyzeUploadedFile,
  createBill,
  deleteAttachmentRecord,
  deleteBill,
  openAttachment,
  resolveAttachmentPreview,
  updateBill,
  uploadAttachment,
} from '@/services/dataService';
import { billSchema } from '@/lib/validation';
import {
  computeBillsByCategory,
  computeDashboardMetrics,
  computeMonthlyBills,
} from '@/utils/calculations';
import { formatDateShort } from '@/utils/dateUtils';
import { cn, formatCurrency } from '@/lib/utils';
import type { AttachmentMeta, Bill, FileAnalysisResult } from '@/types';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { FileAttachmentField, formatFileSize } from '@/components/ui/FileAttachmentField';
import { FileAnalysisPanel } from '@/components/ui/FileAnalysisPanel';
import { AttachmentPreviewModal, type PreviewAttachmentState } from '@/components/ui/AttachmentPreviewModal';
import { AnimatedCounter } from '@/components/ui/AnimatedCounter';
import { Tilt3DCard } from '@/components/ui/Tilt3DCard';

const CHART_COLORS = ['#005CAD', '#378BEE', '#55C8FF', '#8BDFFF', '#465F85', '#169C6F'];
const BILL_CATEGORIES = [
  'Housing',
  'Utilities',
  'Internet & Phone',
  'Cloud & Subscriptions',
  'Transport',
  'Education',
  'Other',
];

export function BillsPage() {
  const { user } = useAuth();
  const { data: workspace, invalidateWorkspace } = useWorkspace();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const timezone = workspace?.profile?.timezone || 'UTC';
  const currency = workspace?.profile?.currency || 'USD';
  const bills = useMemo(() => workspace?.bills ?? [], [workspace?.bills]);
  const billReportFiles = useMemo(
    () => (workspace?.file_attachments ?? []).filter((f) => f.entity_type === 'bill_report'),
    [workspace?.file_attachments],
  );

  const [filter, setFilter] = useState<'all' | 'unpaid' | 'paid'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<Bill | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Utilities');
  const [amount, setAmount] = useState('');
  const [billDate, setBillDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [dueDate, setDueDate] = useState(format(new Date(Date.now() + 7 * 86400 * 1000), 'yyyy-MM-dd'));
  const [paid, setPaid] = useState(false);
  const [notes, setNotes] = useState('');
  const [billAttachment, setBillAttachment] = useState<AttachmentMeta | null>(null);
  const [originalBillAttachmentPath, setOriginalBillAttachmentPath] = useState<string | null>(null);
  const [stagedBillAttachments, setStagedBillAttachments] = useState<string[]>([]);
  const [billAnalysis, setBillAnalysis] = useState<FileAnalysisResult | null>(null);
  const [analyzingBillFile, setAnalyzingBillFile] = useState(false);
  const [reportAnalysis, setReportAnalysis] = useState<FileAnalysisResult | null>(null);
  const [analyzingReport, setAnalyzingReport] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Bill | null>(null);
  const [previewState, setPreviewState] = useState<{
    preview: PreviewAttachmentState;
    meta: AttachmentMeta;
  } | null>(null);

  const handleOpenPreview = async (meta: AttachmentMeta) => {
    try {
      const preview = await resolveAttachmentPreview(meta);
      setPreviewState({ preview, meta });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Could not open file', description: (err as Error).message });
    }
  };

  const handleClosePreview = () => {
    if (previewState?.preview.url) {
      URL.revokeObjectURL(previewState.preview.url);
    }
    setPreviewState(null);
  };

  useEffect(() => {
    if (searchParams.get('new') === 'bill') {
      openCreate();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  function openCreate() {
    setEditingBill(null);
    setTitle('');
    setCategory('Utilities');
    setAmount('');
    setBillDate(format(new Date(), 'yyyy-MM-dd'));
    setDueDate(format(new Date(Date.now() + 7 * 86400 * 1000), 'yyyy-MM-dd'));
    setPaid(false);
    setNotes('');
    setBillAttachment(null);
    setOriginalBillAttachmentPath(null);
    setStagedBillAttachments([]);
    setBillAnalysis(null);
    setAnalyzingBillFile(false);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(bill: Bill) {
    setEditingBill(bill);
    setTitle(bill.title);
    setCategory(bill.category);
    setAmount(String(bill.amount));
    setBillDate(format(parseISO(bill.bill_date), 'yyyy-MM-dd'));
    setDueDate(format(parseISO(bill.due_date), 'yyyy-MM-dd'));
    setPaid(bill.paid);
    setNotes(bill.notes || '');
    const existingAttachment = bill.attachment_name
      ? {
          attachment_path: bill.attachment_path,
          attachment_name: bill.attachment_name,
          attachment_mime: bill.attachment_mime,
          attachment_size: bill.attachment_size,
          attachment_url: bill.attachment_url,
        }
      : null;
    setBillAttachment(existingAttachment);
    setOriginalBillAttachmentPath(bill.attachment_path ?? null);
    setStagedBillAttachments([]);
    setBillAnalysis(null);
    setAnalyzingBillFile(false);
    setFormError(null);
    setModalOpen(true);
  }

  function closeBillModal() {
    for (const path of stagedBillAttachments) {
      void deleteAttachmentRecord(path);
    }
    setStagedBillAttachments([]);
    setBillAnalysis(null);
    setAnalyzingBillFile(false);
    setModalOpen(false);
  }

  function applyAnalysisToBillForm(analysis: FileAnalysisResult) {
    if (analysis.suggestedTitle) setTitle(analysis.suggestedTitle);
    if (typeof analysis.suggestedAmount === 'number' && !Number.isNaN(analysis.suggestedAmount)) {
      setAmount(String(analysis.suggestedAmount));
    }
    if (analysis.suggestedCategory && BILL_CATEGORIES.includes(analysis.suggestedCategory)) {
      setCategory(analysis.suggestedCategory);
    }
    if (analysis.suggestedBillDate && /^\d{4}-\d{2}-\d{2}$/.test(analysis.suggestedBillDate)) {
      setBillDate(analysis.suggestedBillDate);
    }
    if (analysis.suggestedDueDate && /^\d{4}-\d{2}-\d{2}$/.test(analysis.suggestedDueDate)) {
      setDueDate(analysis.suggestedDueDate);
    }
    if (analysis.summary) {
      setNotes((prev) => prev || analysis.summary.slice(0, 220));
    }
    pushToast({ kind: 'success', title: 'Auto-filled bill fields from file analysis' });
  }

  const metrics = useMemo(() => computeDashboardMetrics([], [], [], bills), [bills]);
  const categoryData = useMemo(() => computeBillsByCategory(bills), [bills]);
  const monthlyData = useMemo(() => computeMonthlyBills(bills), [bills]);

  const filteredBills = useMemo(
    () =>
      bills.filter((b) => {
        if (filter === 'unpaid') return !b.paid;
        if (filter === 'paid') return b.paid;
        return true;
      }),
    [bills, filter],
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    const parsed = billSchema.safeParse({
      title,
      category,
      amount: Number(amount),
      bill_date: new Date(`${billDate}T12:00:00`).toISOString(),
      due_date: new Date(`${dueDate}T12:00:00`).toISOString(),
      paid,
      notes: notes || null,
      attachment_path: billAttachment?.attachment_path ?? null,
      attachment_name: billAttachment?.attachment_name ?? null,
      attachment_mime: billAttachment?.attachment_mime ?? null,
      attachment_size: billAttachment?.attachment_size ?? null,
      attachment_url: billAttachment?.attachment_url ?? null,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Check bill fields.');
      return;
    }

    setSaving(true);
    try {
      if (editingBill) {
        await updateBill(editingBill.id, parsed.data);
        pushToast({ kind: 'success', title: `Updated "${parsed.data.title}"` });
      } else {
        await createBill(user.id, parsed.data);
        pushToast({ kind: 'success', title: `Added "${parsed.data.title}"` });
      }
      const finalPath = parsed.data.attachment_path ?? null;
      const toCleanup = new Set<string>();
      if (originalBillAttachmentPath && originalBillAttachmentPath !== finalPath) {
        toCleanup.add(originalBillAttachmentPath);
      }
      for (const path of stagedBillAttachments) {
        if (path !== finalPath) toCleanup.add(path);
      }
      for (const path of toCleanup) {
        await deleteAttachmentRecord(path);
      }
      setStagedBillAttachments([]);
      await invalidateWorkspace();
      setModalOpen(false);
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePaid = async (bill: Bill) => {
    try {
      await updateBill(bill.id, { paid: !bill.paid });
      await invalidateWorkspace();
      pushToast({
        kind: 'success',
        title: !bill.paid ? `Settled "${bill.title}"` : `Reopened "${bill.title}"`,
      });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Update failed', description: (err as Error).message });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteBill(deleteTarget.id);
      await invalidateWorkspace();
      pushToast({ kind: 'info', title: `Deleted "${deleteTarget.title}"` });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Delete failed', description: (err as Error).message });
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-ll-navy">Bills &amp; Expenses</h1>
          <p className="text-sm text-ll-muted mt-1">
            Track upcoming invoices, settle unpaid balances, and monitor category spending.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${bills.length})` },
                { id: 'unpaid', label: `Unpaid (${metrics.unpaidBillsCount})` },
                { id: 'paid', label: `Paid (${bills.length - metrics.unpaidBillsCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  'px-3.5 py-2 rounded-full text-xs font-semibold transition-all',
                  filter === tab.id
                    ? 'll-btn-primary text-white'
                    : 'bg-ll-surface-elevated border border-ll-border text-ll-muted hover:text-ll-navy',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={bills.length === 0}
            onClick={() => {
              const csvCell = (val: string | number | null | undefined) =>
                `"${String(val ?? '').replace(/"/g, '""')}"`;
              const rows = [
                ['Title', 'Category', 'Amount', 'Currency', 'Bill Date', 'Due Date', 'Status', 'Attachment', 'Notes'],
                ...bills.map((b) => [
                  b.title,
                  b.category,
                  b.amount.toFixed(2),
                  currency,
                  formatDateShort(b.bill_date, timezone),
                  formatDateShort(b.due_date, timezone),
                  b.paid ? 'Paid' : 'Unpaid',
                  b.attachment_name || '',
                  b.notes || '',
                ]),
              ];
              const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = `lifeloop-bill-report-${new Date().toISOString().slice(0, 10)}.csv`;
              link.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-ll-surface-elevated border border-ll-border text-xs font-semibold text-ll-navy hover:border-ll-electric disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-ll-primary-accessible" />
            <span>Export Report (CSV)</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="ll-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Add Bill</span>
          </button>
        </div>
      </div>

      {/* Overview 3D Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Tilt3DCard maxTilt={7} className="rounded-[22px]">
          <article className="ll-glass-card p-5 h-full">
            <p className="text-xs font-medium text-ll-muted">Total Tracked Expenses</p>
            <p className="font-display font-bold text-2xl text-ll-navy tabular-nums mt-1">
              <AnimatedCounter value={metrics.totalBillsAmount} formatter={(n) => formatCurrency(n, currency)} />
            </p>
            <p className="font-mono text-xs text-ll-muted mt-1 tabular-nums">{bills.length} bills recorded</p>
          </article>
        </Tilt3DCard>
        <Tilt3DCard maxTilt={7} className="rounded-[22px]">
          <article className="ll-glass-card p-5 h-full">
            <p className="text-xs font-medium text-ll-muted">Settled / Paid</p>
            <p className="font-display font-bold text-2xl text-ll-success tabular-nums mt-1">
              {formatCurrency(metrics.paidBillsTotal, currency)}
            </p>
            <p className="font-mono text-xs text-ll-muted mt-1 tabular-nums">
              {bills.length - metrics.unpaidBillsCount} settled
            </p>
          </article>
        </Tilt3DCard>
        <Tilt3DCard maxTilt={7} className="rounded-[22px]">
          <article className="ll-glass-card p-5 h-full border-ll-electric/45">
            <p className="text-xs font-medium text-ll-muted">Remaining Unpaid</p>
            <p className="font-display font-bold text-2xl text-ll-primary-accessible tabular-nums mt-1">
              {formatCurrency(metrics.unpaidBillsTotal, currency)}
            </p>
            <p className="font-mono text-xs text-ll-warning mt-1 tabular-nums">
              {metrics.unpaidBillsCount} unpaid bill(s)
            </p>
          </article>
        </Tilt3DCard>
      </section>

      {/* Recharts Analytics */}
      {bills.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 ll-glass-card p-6 space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg text-ll-navy">Monthly Overview</h2>
              <p className="text-xs text-ll-muted">Paid vs. unpaid expenses grouped by bill date</p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="paidGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#378BEE" />
                      <stop offset="100%" stopColor="#005CAD" />
                    </linearGradient>
                    <linearGradient id="unpaidGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8BDFFF" />
                      <stop offset="100%" stopColor="#55C8FF" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DCEAF8" opacity={0.6} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#5A718B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#5A718B' }} />
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val ?? 0), currency)}
                    contentStyle={{
                      borderRadius: 14,
                      borderColor: '#DCEAF8',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="paid" name="Paid" stackId="a" fill="url(#paidGrad)" radius={[0, 0, 6, 6]} />
                  <Bar dataKey="unpaid" name="Unpaid" stackId="a" fill="url(#unpaidGrad)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 ll-glass-card p-6 space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg text-ll-navy">By Category</h2>
              <p className="text-xs text-ll-muted">Spend distribution across categories</p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {categoryData.map((entry, idx) => (
                      <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatCurrency(Number(val ?? 0), currency)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

      {/* Bills Grid */}
      {filteredBills.length === 0 ? (
        <EmptyState
          variant="bills"
          title="No bills in this view"
          description="Add a recurring or one-time bill to track due dates and spending."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="ll-btn-primary px-4 py-2 rounded-xl text-xs font-semibold"
            >
              Add Bill
            </button>
          }
        />
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredBills.map((bill) => (
            <motion.article
              key={bill.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                'll-glass-card p-5 flex flex-col justify-between gap-4',
                !bill.paid && 'border-ll-electric/45',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={cn(
                      'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                      bill.paid
                        ? 'bg-[var(--ll-success-bg)] text-ll-success'
                        : 'bg-ll-bg-2 text-ll-primary-accessible',
                    )}
                  >
                    {bill.paid ? <CheckCircle2 className="w-5 h-5" /> : <Receipt className="w-5 h-5" />}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display font-semibold text-base text-ll-navy truncate">{bill.title}</h3>
                    <p className="text-xs text-ll-muted">
                      {bill.category} · Due {formatDateShort(bill.due_date, timezone)}
                    </p>
                    {bill.notes && <p className="text-xs text-ll-muted mt-1">{bill.notes}</p>}
                    {bill.attachment_name && bill.attachment_path && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await openAttachment(bill);
                          } catch (err) {
                            pushToast({ kind: 'error', title: 'Could not open file', description: (err as Error).message });
                          }
                        }}
                        className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-ll-bg-2 border border-ll-border text-[11px] font-semibold text-ll-primary-accessible hover:border-ll-electric"
                      >
                        <Paperclip className="w-3 h-3" />
                        <span className="truncate max-w-[180px]">{bill.attachment_name}</span>
                      </button>
                    )}
                  </div>
                </div>
                <span
                  className={cn(
                    'px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0',
                    bill.paid
                      ? 'bg-[var(--ll-success-bg)] text-ll-success'
                      : 'bg-[var(--ll-warning-bg)] text-ll-warning',
                  )}
                >
                  {bill.paid ? 'Paid' : 'Unpaid'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-ll-border">
                <span className="font-display font-bold text-xl text-ll-navy tabular-nums">
                  {formatCurrency(bill.amount, currency)}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(bill)}
                    aria-label={`Edit ${bill.title}`}
                    className="p-2 rounded-xl text-ll-muted hover:text-ll-primary-accessible hover:bg-ll-bg-2"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(bill)}
                    aria-label={`Delete ${bill.title}`}
                    className="p-2 rounded-xl text-ll-muted hover:text-ll-danger hover:bg-[var(--ll-danger-bg)]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePaid(bill)}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all',
                      bill.paid
                        ? 'bg-ll-bg-2 text-ll-navy border border-ll-border hover:border-ll-electric'
                        : 'll-btn-primary text-white',
                    )}
                  >
                    {bill.paid ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Mark Unpaid</span>
                      </>
                    ) : (
                      <span>Pay {formatCurrency(bill.amount, currency)}</span>
                    )}
                  </button>
                </div>
              </div>
            </motion.article>
          ))}
        </section>
      )}

      {/* Bill Reports & Uploaded Documents */}
      <section className="ll-glass-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-lg text-ll-navy">Bill Reports &amp; Uploaded Documents</h2>
            <p className="text-xs text-ll-muted">
              Upload any monthly bill report, utility statement, invoice PDF, spreadsheet, or receipt image.
            </p>
          </div>
          <span className="font-mono text-xs text-ll-muted tabular-nums">{billReportFiles.length} file(s)</span>
        </div>

        <FileAttachmentField
          label="Upload Bill Report / Statement"
          value={null}
          onSelectFile={async (file) => {
            if (!user) return;
            setAnalyzingReport(true);
            try {
              const [, analysis] = await Promise.all([
                uploadAttachment(user.id, 'bill_report', file),
                analyzeUploadedFile(file),
              ]);
              setReportAnalysis(analysis);
              await invalidateWorkspace();
              pushToast({ kind: 'success', title: `Uploaded & analyzed "${file.name}"` });
            } catch (err) {
              pushToast({ kind: 'error', title: 'Upload failed', description: (err as Error).message });
            } finally {
              setAnalyzingReport(false);
            }
          }}
          onRemoveFile={async () => {}}
        />

        <FileAnalysisPanel
          analyzing={analyzingReport}
          analysis={reportAnalysis}
          currency={currency}
          onCreateBill={(analysis) => {
            openCreate();
            applyAnalysisToBillForm(analysis);
            setBillAnalysis(analysis);
          }}
          onDismiss={() => setReportAnalysis(null)}
        />

        {billReportFiles.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <AnimatePresence>
              {billReportFiles.map((fileRec) => (
                <motion.div
                  key={fileRec.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-ll-bg-2/70 border border-ll-border"
                >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-ll-primary-accessible shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ll-navy truncate">{fileRec.file_name}</p>
                    <p className="font-mono text-[11px] text-ll-muted">
                      {formatFileSize(fileRec.file_size)} · {formatDateShort(fileRec.created_at, timezone)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      setAnalyzingReport(true);
                      try {
                        const analysis = await analyzeExistingAttachment({
                          attachment_path: fileRec.data_url ? `demo://${fileRec.id}` : `db://${fileRec.id}`,
                          attachment_name: fileRec.file_name,
                          attachment_mime: fileRec.mime_type,
                          attachment_url: fileRec.data_url,
                        });
                        setReportAnalysis(analysis);
                      } catch (err) {
                        pushToast({ kind: 'error', title: 'Analysis failed', description: (err as Error).message });
                      } finally {
                        setAnalyzingReport(false);
                      }
                    }}
                    title="Extract & analyze file content"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-ll-surface-elevated border border-ll-border text-[11px] font-semibold text-ll-primary-accessible hover:border-ll-electric"
                  >
                    <Sparkles className="w-3 h-3" />
                    Analyze
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleOpenPreview({
                        attachment_path: fileRec.data_url ? `demo://${fileRec.id}` : `db://${fileRec.id}`,
                        attachment_name: fileRec.file_name,
                        attachment_mime: fileRec.mime_type,
                        attachment_url: fileRec.data_url,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-ll-surface-elevated border border-ll-border text-[11px] font-semibold text-ll-primary-accessible hover:border-ll-electric"
                  >
                    View
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await openAttachment(
                          {
                            attachment_path: fileRec.data_url ? `demo://${fileRec.id}` : `db://${fileRec.id}`,
                            attachment_name: fileRec.file_name,
                            attachment_mime: fileRec.mime_type,
                            attachment_url: fileRec.data_url,
                          },
                          true,
                        );
                      } catch (err) {
                        pushToast({ kind: 'error', title: 'Download failed', description: (err as Error).message });
                      }
                    }}
                    aria-label={`Download ${fileRec.file_name}`}
                    className="p-1.5 rounded-lg bg-ll-surface-elevated border border-ll-border text-ll-muted hover:text-ll-primary-accessible hover:border-ll-electric"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAttachmentRecord(fileRec.data_url ? `demo://${fileRec.id}` : `db://${fileRec.id}`);
                      await invalidateWorkspace();
                      pushToast({ kind: 'info', title: `Removed "${fileRec.file_name}"` });
                    }}
                    aria-label={`Delete ${fileRec.file_name}`}
                    className="p-1.5 rounded-lg text-ll-muted hover:text-ll-danger hover:bg-[var(--ll-danger-bg)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* Add/Edit Bill Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeBillModal}
              className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              className="relative z-10 w-full max-w-md max-h-[90vh] overflow-y-auto ll-glass-card-strong p-6"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display font-bold text-lg text-ll-navy">
                  {editingBill ? 'Edit Bill' : 'Add Bill / Expense'}
                </h2>
                <button
                  type="button"
                  onClick={closeBillModal}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-ll-muted hover:text-ll-navy"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {formError && (
                <div className="mb-3 p-2.5 rounded-xl bg-[var(--ll-danger-bg)] text-xs text-ll-danger">{formError}</div>
              )}

              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label htmlFor="bill-title" className="block text-xs font-semibold text-ll-navy mb-1">
                    Bill title
                  </label>
                  <input
                    id="bill-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Electricity Utility"
                    className="ll-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bill-amount" className="block text-xs font-semibold text-ll-navy mb-1">
                      Amount ({currency})
                    </label>
                    <input
                      id="bill-amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="48.50"
                      className="ll-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="bill-category" className="block text-xs font-semibold text-ll-navy mb-1">
                      Category
                    </label>
                    <select
                      id="bill-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="ll-input w-full px-3 py-2 text-sm"
                    >
                      {BILL_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bill-date" className="block text-xs font-semibold text-ll-navy mb-1">
                      Bill date
                    </label>
                    <input
                      id="bill-date"
                      type="date"
                      required
                      value={billDate}
                      onChange={(e) => setBillDate(e.target.value)}
                      className="ll-input w-full px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="bill-due" className="block text-xs font-semibold text-ll-navy mb-1">
                      Due date
                    </label>
                    <input
                      id="bill-due"
                      type="date"
                      required
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="ll-input w-full px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bill-notes" className="block text-xs font-semibold text-ll-navy mb-1">
                    Notes (optional)
                  </label>
                  <input
                    id="bill-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Invoice # or payment reference"
                    className="ll-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <FileAttachmentField
                  label="Receipt / Invoice / Bill Report (optional)"
                  value={billAttachment}
                  onSelectFile={async (file) => {
                    if (!user) return;
                    setFormError(null);
                    setAnalyzingBillFile(true);
                    try {
                      const [uploaded, analysis] = await Promise.all([
                        uploadAttachment(user.id, 'bill', file),
                        analyzeUploadedFile(file),
                      ]);
                      if (uploaded.attachment_path) {
                        setStagedBillAttachments((prev) => [...prev, uploaded.attachment_path!]);
                      }
                      setBillAttachment(uploaded);
                      setBillAnalysis(analysis);
                      if (!editingBill || (!title.trim() && !amount.trim())) {
                        applyAnalysisToBillForm(analysis);
                      }
                    } catch (err) {
                      setFormError((err as Error).message);
                    } finally {
                      setAnalyzingBillFile(false);
                    }
                  }}
                  onOpenFile={billAttachment ? () => handleOpenPreview(billAttachment) : undefined}
                  onRemoveFile={async () => {
                    setBillAttachment(null);
                    setBillAnalysis(null);
                  }}
                />

                <FileAnalysisPanel
                  analyzing={analyzingBillFile}
                  analysis={billAnalysis}
                  currency={currency}
                  applyLabel="Auto-Fill Bill Fields"
                  onApplyToForm={applyAnalysisToBillForm}
                  onDismiss={() => setBillAnalysis(null)}
                />

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paid}
                    onChange={(e) => setPaid(e.target.checked)}
                    className="w-4 h-4 rounded border-ll-border text-ll-primary"
                  />
                  <span className="text-xs font-semibold text-ll-navy">Already paid</span>
                </label>

                <div className="flex justify-end gap-2 pt-3 border-t border-ll-border">
                  <button
                    type="button"
                    onClick={closeBillModal}
                    className="px-4 py-2 rounded-xl border border-ll-border text-sm font-semibold text-ll-navy"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="ll-btn-primary px-5 py-2 rounded-xl text-sm font-semibold"
                  >
                    {saving ? 'Saving...' : 'Save Bill'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete bill?"
        description={`Remove "${deleteTarget?.title ?? ''}" from your expense tracker?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <AttachmentPreviewModal
        preview={previewState?.preview ?? null}
        onClose={handleClosePreview}
        onDownload={() => {
          if (previewState?.meta) {
            void openAttachment(previewState.meta, true);
          }
        }}
      />
    </div>
  );
}
