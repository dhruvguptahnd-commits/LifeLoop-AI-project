import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BellRing,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  LayoutGrid,
  List,
  Mail,
  Paperclip,
  Plus,
  Repeat,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  isSameDay,
  parseISO,
  startOfMonth,
  subMonths,
} from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useWorkspace } from '@/hooks/useWorkspace';
import {
  analyzeUploadedFile,
  createReminder,
  createTask,
  deleteAttachmentRecord,
  deleteReminder,
  deleteTask,
  openAttachment,
  processDueReminders,
  resolveAttachmentPreview,
  sendReminderEmailNow,
  updateTask,
  uploadAttachment,
} from '@/services/dataService';
import { reminderSchema, taskSchema } from '@/lib/validation';
import { formatDateTimeInTz, isTodayInTz, isUpcomingDate } from '@/utils/dateUtils';
import { cn } from '@/lib/utils';
import type {
  AttachmentMeta,
  FileAnalysisResult,
  NotificationLog,
  Reminder,
  ReminderRecurrence,
  Task,
  TaskFilter,
  TaskPriority,
  TaskSort,
} from '@/types';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { FileAttachmentField } from '@/components/ui/FileAttachmentField';
import { FileAnalysisPanel } from '@/components/ui/FileAnalysisPanel';
import { AttachmentPreviewModal, type PreviewAttachmentState } from '@/components/ui/AttachmentPreviewModal';
import { Tilt3DCard } from '@/components/ui/Tilt3DCard';

const PRIORITY_WEIGHT: Record<TaskPriority, number> = { high: 3, medium: 2, low: 1 };

export function TasksPage() {
  const { user } = useAuth();
  const { data: workspace, invalidateWorkspace } = useWorkspace();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const timezone = workspace?.profile?.timezone || 'UTC';
  const tasks = useMemo(() => workspace?.tasks ?? [], [workspace?.tasks]);
  const reminders = useMemo(() => workspace?.reminders ?? [], [workspace?.reminders]);
  const emailLogByReminder = useMemo(() => {
    const map = new Map<string, NotificationLog>();
    for (const log of workspace?.notification_log ?? []) {
      if (!log.reminder_id || log.channel === 'in_app') continue;
      if (!map.has(log.reminder_id)) {
        map.set(log.reminder_id, log);
      }
    }
    return map;
  }, [workspace?.notification_log]);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [sort, setSort] = useState<TaskSort>('due_asc');
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<Date>(new Date());

  // Task modal state
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskCategory, setTaskCategory] = useState('Personal');
  const [taskDue, setTaskDue] = useState('');
  const [taskAttachment, setTaskAttachment] = useState<AttachmentMeta | null>(null);
  const [originalTaskAttachmentPath, setOriginalTaskAttachmentPath] = useState<string | null>(null);
  const [stagedTaskAttachments, setStagedTaskAttachments] = useState<string[]>([]);
  const [taskAnalysis, setTaskAnalysis] = useState<FileAnalysisResult | null>(null);
  const [analyzingTaskFile, setAnalyzingTaskFile] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [savingTask, setSavingTask] = useState(false);

  // Reminder modal state
  const [remModalOpen, setRemModalOpen] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remDesc, setRemDesc] = useState('');
  const [remDateTime, setRemDateTime] = useState('');
  const [remRecurrence, setRemRecurrence] = useState<ReminderRecurrence>('none');
  const [remTaskId, setRemTaskId] = useState('');
  const [remBillId, setRemBillId] = useState('');
  const [remAttachment, setRemAttachment] = useState<AttachmentMeta | null>(null);
  const [stagedRemAttachments, setStagedRemAttachments] = useState<string[]>([]);
  const [remAnalysis, setRemAnalysis] = useState<FileAnalysisResult | null>(null);
  const [analyzingRemFile, setAnalyzingRemFile] = useState(false);
  const [remError, setRemError] = useState<string | null>(null);
  const [savingRem, setSavingRem] = useState(false);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [checkingDue, setCheckingDue] = useState(false);

  // Confirm delete state
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'task' | 'reminder'; id: string; title: string } | null>(
    null,
  );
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
    const newParam = searchParams.get('new');
    if (newParam === 'task') {
      openCreateTask();
      setSearchParams({}, { replace: true });
    } else if (newParam === 'reminder') {
      openCreateReminder();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  function openCreateTask() {
    setEditingTask(null);
    setTaskTitle('');
    setTaskDesc('');
    setTaskPriority('medium');
    setTaskCategory('Personal');
    setTaskDue('');
    setTaskAttachment(null);
    setOriginalTaskAttachmentPath(null);
    setStagedTaskAttachments([]);
    setTaskAnalysis(null);
    setAnalyzingTaskFile(false);
    setTaskError(null);
    setTaskModalOpen(true);
  }

  function openEditTask(task: Task) {
    setEditingTask(task);
    setTaskTitle(task.title);
    setTaskDesc(task.description || '');
    setTaskPriority(task.priority);
    setTaskCategory(task.category || 'Personal');
    setTaskDue(task.due_at ? format(parseISO(task.due_at), "yyyy-MM-dd'T'HH:mm") : '');
    setTaskAttachment(
      task.attachment_name
        ? {
            attachment_path: task.attachment_path,
            attachment_name: task.attachment_name,
            attachment_mime: task.attachment_mime,
            attachment_size: task.attachment_size,
            attachment_url: task.attachment_url,
          }
        : null,
    );
    setOriginalTaskAttachmentPath(task.attachment_path ?? null);
    setStagedTaskAttachments([]);
    setTaskAnalysis(null);
    setAnalyzingTaskFile(false);
    setTaskError(null);
    setTaskModalOpen(true);
  }

  function closeTaskModal() {
    for (const path of stagedTaskAttachments) {
      void deleteAttachmentRecord(path);
    }
    setStagedTaskAttachments([]);
    setTaskAnalysis(null);
    setAnalyzingTaskFile(false);
    setTaskModalOpen(false);
  }

  function openCreateReminder() {
    setRemTitle('');
    setRemDesc('');
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
    tomorrow.setHours(9, 0, 0, 0);
    setRemDateTime(format(tomorrow, "yyyy-MM-dd'T'HH:mm"));
    setRemRecurrence('none');
    setRemTaskId('');
    setRemBillId('');
    setRemAttachment(null);
    setStagedRemAttachments([]);
    setRemAnalysis(null);
    setAnalyzingRemFile(false);
    setRemError(null);
    setRemModalOpen(true);
  }

  function closeReminderModal() {
    for (const path of stagedRemAttachments) {
      void deleteAttachmentRecord(path);
    }
    setStagedRemAttachments([]);
    setRemAnalysis(null);
    setAnalyzingRemFile(false);
    setRemModalOpen(false);
  }

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (q && !t.title.toLowerCase().includes(q) && !(t.description ?? '').toLowerCase().includes(q)) {
          return false;
        }
        if (filter === 'today') return isTodayInTz(t.due_at, timezone);
        if (filter === 'upcoming') return !t.completed && isUpcomingDate(t.due_at);
        if (filter === 'pending') return !t.completed;
        if (filter === 'completed') return t.completed;
        return true;
      })
      .sort((a, b) => {
        if (sort === 'priority_desc') return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
        if (sort === 'created_desc') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        const aTime = a.due_at ? new Date(a.due_at).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = b.due_at ? new Date(b.due_at).getTime() : Number.MAX_SAFE_INTEGER;
        return aTime - bTime;
      });
  }, [tasks, search, filter, sort, timezone]);

  const monthDays = useMemo(
    () =>
      eachDayOfInterval({
        start: startOfMonth(calendarMonth),
        end: endOfMonth(calendarMonth),
      }),
    [calendarMonth],
  );

  const remindersForSelectedDay = useMemo(
    () =>
      reminders.filter((r) => {
        try {
          return isSameDay(parseISO(r.remind_at), selectedDay);
        } catch {
          return false;
        }
      }),
    [reminders, selectedDay],
  );

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setTaskError(null);

    const dueIso = taskDue ? new Date(taskDue).toISOString() : null;
    const parsed = taskSchema.safeParse({
      title: taskTitle,
      description: taskDesc || null,
      priority: taskPriority,
      category: taskCategory || 'Personal',
      due_at: dueIso,
      attachment_path: taskAttachment?.attachment_path ?? null,
      attachment_name: taskAttachment?.attachment_name ?? null,
      attachment_mime: taskAttachment?.attachment_mime ?? null,
      attachment_size: taskAttachment?.attachment_size ?? null,
      attachment_url: taskAttachment?.attachment_url ?? null,
    });

    if (!parsed.success) {
      setTaskError(parsed.error.issues[0]?.message || 'Please check task fields.');
      return;
    }

    setSavingTask(true);
    try {
      if (editingTask) {
        await updateTask(editingTask.id, parsed.data);
        pushToast({ kind: 'success', title: 'Task updated' });
      } else {
        await createTask(user.id, parsed.data);
        pushToast({ kind: 'success', title: 'Task created' });
      }
      const finalPath = parsed.data.attachment_path ?? null;
      const toCleanup = new Set<string>();
      if (originalTaskAttachmentPath && originalTaskAttachmentPath !== finalPath) {
        toCleanup.add(originalTaskAttachmentPath);
      }
      for (const path of stagedTaskAttachments) {
        if (path !== finalPath) toCleanup.add(path);
      }
      for (const path of toCleanup) {
        await deleteAttachmentRecord(path);
      }
      setStagedTaskAttachments([]);
      await invalidateWorkspace();
      setTaskModalOpen(false);
    } catch (err) {
      setTaskError((err as Error).message);
    } finally {
      setSavingTask(false);
    }
  };

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setRemError(null);

    const remindDate = new Date(remDateTime);
    if (Number.isNaN(remindDate.getTime()) || remindDate.getTime() <= Date.now()) {
      setRemError('Reminder date and time must be in the future.');
      return;
    }

    const parsed = reminderSchema.safeParse({
      title: remTitle,
      description: remDesc || null,
      remind_at: remindDate.toISOString(),
      recurrence: remRecurrence,
      related_task_id: remTaskId || null,
      related_bill_id: remBillId || null,
      attachment_path: remAttachment?.attachment_path ?? null,
      attachment_name: remAttachment?.attachment_name ?? null,
      attachment_mime: remAttachment?.attachment_mime ?? null,
      attachment_size: remAttachment?.attachment_size ?? null,
      attachment_url: remAttachment?.attachment_url ?? null,
    });

    if (!parsed.success) {
      setRemError(parsed.error.issues[0]?.message || 'Please check reminder fields.');
      return;
    }

    setSavingRem(true);
    try {
      const { log } = await createReminder(user.id, parsed.data);
      const finalPath = parsed.data.attachment_path ?? null;
      for (const path of stagedRemAttachments) {
        if (path !== finalPath) await deleteAttachmentRecord(path);
      }
      setStagedRemAttachments([]);
      await invalidateWorkspace();
      setRemModalOpen(false);
      if (log?.status === 'failed') {
        pushToast({
          kind: 'error',
          title: 'Reminder saved, email failed',
          description: log.error ? `${log.message} (${log.error})` : log.message,
        });
      } else if (log?.status === 'not_configured' || log?.status === 'skipped') {
        pushToast({
          kind: 'info',
          title: 'Reminder scheduled (in-app only)',
          description: log.message,
        });
      } else {
        pushToast({
          kind: 'success',
          title: 'Reminder scheduled',
          description: log?.message || 'Email & in-app alerts armed for the scheduled time.',
        });
      }
    } catch (err) {
      setRemError((err as Error).message);
    } finally {
      setSavingRem(false);
    }
  };

  const handleSendReminderEmail = async (rem: Reminder) => {
    setSendingEmailId(rem.id);
    try {
      const res = await sendReminderEmailNow(rem);
      await invalidateWorkspace();
      if (res.log.status === 'sent') {
        pushToast({
          kind: 'success',
          title: 'Reminder email triggered',
          description: res.log.message,
        });
      } else if (res.log.status === 'failed') {
        pushToast({
          kind: 'error',
          title: 'Email delivery failed',
          description: res.log.error ? `${res.log.message} (${res.log.error})` : res.log.message,
        });
      } else {
        pushToast({
          kind: 'info',
          title: 'Email automation skipped',
          description: res.log.message,
        });
      }
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Could not send reminder email',
        description: (err as Error).message,
      });
    } finally {
      setSendingEmailId(null);
    }
  };

  const handleCheckDueReminders = async () => {
    setCheckingDue(true);
    try {
      const res = await processDueReminders();
      await invalidateWorkspace();
      if (res.processed === 0) {
        pushToast({
          kind: 'info',
          title: 'No due reminders right now',
          description: 'All upcoming reminders are still ahead of schedule.',
        });
      } else {
        const failedNote = res.notifications.find((n) => n.status === 'failed');
        if (failedNote) {
          pushToast({
            kind: 'error',
            title: `Processed ${res.processed} reminder(s), email failed`,
            description: failedNote.error ? `${failedNote.message} (${failedNote.error})` : failedNote.message,
          });
        } else {
          pushToast({
            kind: 'success',
            title: `Processed ${res.processed} due reminder(s)`,
            description: 'Due alerts and Make.com email triggers dispatched.',
          });
        }
      }
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Due check failed',
        description: (err as Error).message,
      });
    } finally {
      setCheckingDue(false);
    }
  };

  const handleToggleTask = async (task: Task) => {
    try {
      await updateTask(task.id, { completed: !task.completed });
      await invalidateWorkspace();
      pushToast({
        kind: 'success',
        title: !task.completed ? 'Completed!' : 'Task reopened',
      });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Update failed', description: (err as Error).message });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'task') await deleteTask(deleteTarget.id);
      else await deleteReminder(deleteTarget.id);
      await invalidateWorkspace();
      pushToast({ kind: 'success', title: `Deleted "${deleteTarget.title}"` });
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
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-ll-navy">Tasks &amp; Reminders</h1>
          <p className="text-sm text-ll-muted mt-1">
            Organize priorities, deadlines, and automated recurring reminders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openCreateReminder}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ll-surface-elevated border border-ll-border text-sm font-semibold text-ll-navy hover:border-ll-electric transition-colors"
          >
            <BellRing className="w-4 h-4 text-ll-primary-accessible" />
            <span>New Reminder</span>
          </button>
          <button
            type="button"
            onClick={openCreateTask}
            className="ll-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Create Task</span>
          </button>
        </div>
      </div>

      {/* Filters & View Controls */}
      <div className="ll-glass-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Task filters">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'today', label: 'Today' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'pending', label: 'Pending' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={cn(
                'relative px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors',
                filter === tab.id
                  ? 'text-white'
                  : 'bg-ll-surface-elevated border border-ll-border text-ll-muted hover:text-ll-navy',
              )}
            >
              {filter === tab.id && (
                <motion.span
                  layoutId="tasks-filter-pill"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-full ll-btn-primary -z-0"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-ll-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              aria-label="Search tasks"
              className="ll-input w-full pl-9 pr-3 py-2 text-xs"
            />
          </div>

          <select
            aria-label="Sort tasks"
            value={sort}
            onChange={(e) => setSort(e.target.value as TaskSort)}
            className="ll-input px-3 py-2 text-xs font-medium"
          >
            <option value="due_asc">Sort: Due Soonest</option>
            <option value="priority_desc">Sort: Highest Priority</option>
            <option value="created_desc">Sort: Newest</option>
          </select>

          <div className="inline-flex p-1 rounded-xl bg-ll-bg-2 border border-ll-border">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              aria-label="Card view"
              className={cn(
                'p-1.5 rounded-lg',
                viewMode === 'cards' ? 'bg-ll-surface-elevated text-ll-primary-accessible shadow-sm' : 'text-ll-muted',
              )}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Compact list view"
              className={cn(
                'p-1.5 rounded-lg',
                viewMode === 'list' ? 'bg-ll-surface-elevated text-ll-primary-accessible shadow-sm' : 'text-ll-muted',
              )}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Tasks + Reminders Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Tasks Column */}
        <section aria-label="Tasks list" className="lg:col-span-7 space-y-3">
          {filteredTasks.length === 0 ? (
            <EmptyState
              variant="tasks"
              title="No tasks match your filter"
              description="Try adjusting your filter or create a new task."
              action={
                <button
                  type="button"
                  onClick={openCreateTask}
                  className="ll-btn-primary px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  Create Task
                </button>
              }
            />
          ) : viewMode === 'cards' ? (
            <div className="space-y-3">
              {filteredTasks.map((task) => (
                <motion.article
                  key={task.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="ll-glass-card p-5 hover:border-ll-electric/65 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={task.completed}
                        onChange={() => handleToggleTask(task)}
                        className="mt-1 w-5 h-5 rounded-md border-ll-border text-ll-primary focus:ring-ll-electric cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <h2
                          className={cn(
                            'font-display font-semibold text-base',
                            task.completed ? 'line-through text-ll-muted' : 'text-ll-navy',
                          )}
                        >
                          {task.title}
                        </h2>
                        {task.description && <p className="text-xs text-ll-muted mt-1">{task.description}</p>}
                      </div>
                    </label>
                    <PriorityBadge priority={task.priority} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-ll-border">
                    <div className="flex items-center gap-3 text-xs text-ll-muted font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-ll-primary-accessible" />
                        {task.due_at ? formatDateTimeInTz(task.due_at, timezone, 'MMM d, h:mm a') : 'No due date'}
                      </span>
                      <span className="font-sans font-semibold text-ll-primary-accessible">{task.category}</span>
                      {task.attachment_name && task.attachment_path && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await openAttachment(task);
                            } catch (err) {
                              pushToast({ kind: 'error', title: 'Could not open file', description: (err as Error).message });
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-ll-bg-2 border border-ll-border font-sans text-[11px] font-semibold text-ll-primary-accessible hover:border-ll-electric"
                        >
                          <Paperclip className="w-3 h-3" />
                          <span className="truncate max-w-[140px]">{task.attachment_name}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditTask(task)}
                        aria-label={`Edit ${task.title}`}
                        className="p-1.5 rounded-lg text-ll-muted hover:text-ll-primary-accessible hover:bg-ll-bg-2"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'task', id: task.id, title: task.title })}
                        aria-label={`Delete ${task.title}`}
                        className="p-1.5 rounded-lg text-ll-muted hover:text-ll-danger hover:bg-[var(--ll-danger-bg)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
          ) : (
            <div className="ll-glass-card divide-y divide-ll-border overflow-hidden">
              {filteredTasks.map((task) => (
                <div key={task.id} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-ll-bg-2/50">
                  <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={task.completed}
                      onChange={() => handleToggleTask(task)}
                      className="w-4 h-4 rounded border-ll-border text-ll-primary shrink-0"
                    />
                    <span className={cn('text-sm font-medium truncate', task.completed && 'line-through text-ll-muted')}>
                      {task.title}
                    </span>
                  </label>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline font-mono text-[11px] text-ll-muted tabular-nums">
                      {task.due_at ? formatDateTimeInTz(task.due_at, timezone, 'MMM d') : ''}
                    </span>
                    <PriorityBadge priority={task.priority} />
                    <button
                      type="button"
                      onClick={() => openEditTask(task)}
                      aria-label={`Edit ${task.title}`}
                      className="p-1 text-ll-muted hover:text-ll-primary-accessible"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ kind: 'task', id: task.id, title: task.title })}
                      aria-label={`Delete ${task.title}`}
                      className="p-1 text-ll-muted hover:text-ll-danger"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Reminders & Monthly Calendar Column */}
        <aside className="lg:col-span-5 space-y-5">
          <Tilt3DCard maxTilt={4} className="ll-glass-card p-5 space-y-4 rounded-[22px]">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-lg text-ll-navy">
                  {format(calendarMonth, 'MMMM yyyy')}
                </h2>
                <p className="text-xs text-ll-muted">Select a date to inspect reminders</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCalendarMonth((m) => subMonths(m, 1))}
                  aria-label="Previous month"
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-ll-bg-2 text-ll-muted"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarMonth((m) => addMonths(m, 1))}
                  aria-label="Next month"
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-ll-bg-2 text-ll-muted"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-ll-muted">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center font-mono text-xs tabular-nums">
              {Array.from({ length: startOfMonth(calendarMonth).getDay() }).map((_, idx) => (
                <span key={`pad-${idx}`} />
              ))}
              {monthDays.map((day) => {
                const selected = isSameDay(day, selectedDay);
                const hasRem = reminders.some((r) => {
                  try {
                    return isSameDay(parseISO(r.remind_at), day);
                  } catch {
                    return false;
                  }
                });
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={cn(
                      'relative py-2 rounded-xl transition-colors',
                      selected
                        ? 'll-btn-primary text-white font-bold'
                        : 'hover:bg-ll-bg-2 text-ll-navy',
                    )}
                  >
                    {format(day, 'd')}
                    {hasRem && (
                      <span
                        className={cn(
                          'absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full',
                          selected ? 'bg-white' : 'bg-ll-electric',
                        )}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-ll-border space-y-2">
              <p className="text-xs font-semibold text-ll-navy">
                {format(selectedDay, 'MMM d')} Reminders ({remindersForSelectedDay.length})
              </p>
              {remindersForSelectedDay.length === 0 ? (
                <p className="text-xs text-ll-muted">No reminders on this date.</p>
              ) : (
                remindersForSelectedDay.map((r) => (
                  <div key={r.id} className="flex items-center justify-between p-2.5 rounded-xl bg-ll-bg-2 text-xs">
                    <span className="font-medium text-ll-navy truncate">{r.title}</span>
                    <span className="font-mono text-ll-primary-accessible shrink-0">
                      {formatDateTimeInTz(r.remind_at, timezone, 'h:mm a')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </Tilt3DCard>

          {/* Full Reminders List */}
          <div className="ll-glass-card p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base text-ll-navy">All Scheduled Reminders</h2>
                <p className="text-[11px] text-ll-muted mt-0.5">
                  {workspace?.profile?.notification_prefs?.emailMake === false
                    ? 'Email alerts paused in Settings (in-app active)'
                    : workspace?.profile?.email
                      ? `Email alerts → ${workspace.profile.email}`
                      : 'Sign in with email to receive Make.com email alerts'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCheckDueReminders}
                  disabled={checkingDue}
                  title="Check and dispatch due reminders now"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-ll-border text-[11px] font-semibold text-ll-navy hover:border-ll-electric disabled:opacity-50"
                >
                  <BellRing className={cn('w-3 h-3', checkingDue && 'animate-pulse')} />
                  {checkingDue ? 'Checking...' : 'Check due'}
                </button>
                <span className="text-xs font-mono text-ll-muted tabular-nums">{reminders.length}</span>
              </div>
            </div>

            {reminders.length === 0 ? (
              <EmptyState
                variant="reminders"
                title="No reminders scheduled"
                description="Create a reminder for a task, bill, or daily habit."
              />
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {reminders.map((rem) => {
                  const emailLog = emailLogByReminder.get(rem.id);
                  return (
                    <div key={rem.id} className="p-3 rounded-2xl bg-ll-bg-2/70 border border-ll-border space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-sm text-ll-navy">{rem.title}</p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize',
                              rem.status === 'sent'
                                ? 'bg-[var(--ll-success-bg)] text-ll-success'
                                : rem.status === 'due'
                                  ? 'bg-[var(--ll-warning-bg)] text-ll-warning'
                                  : 'bg-ll-surface-elevated text-ll-primary-accessible border border-ll-border',
                            )}
                          >
                            {rem.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSendReminderEmail(rem)}
                            disabled={sendingEmailId === rem.id}
                            aria-label={`Send email for reminder ${rem.title}`}
                            title="Send reminder email now"
                            className="p-1 text-ll-muted hover:text-ll-primary-accessible disabled:opacity-45 transition-colors"
                          >
                            <Mail className={cn('w-3.5 h-3.5', sendingEmailId === rem.id && 'animate-pulse')} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ kind: 'reminder', id: rem.id, title: rem.title })}
                            aria-label={`Delete reminder ${rem.title}`}
                            className="p-1 text-ll-muted hover:text-ll-danger"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-ll-muted font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <CalendarIcon className="w-3 h-3 text-ll-primary-accessible" />
                          {formatDateTimeInTz(rem.remind_at, timezone, 'MMM d, yyyy · h:mm a')}
                        </span>
                        {rem.recurrence !== 'none' && (
                          <span className="inline-flex items-center gap-1 font-sans text-ll-primary-accessible font-semibold capitalize">
                            <Repeat className="w-3 h-3" />
                            {rem.recurrence}
                          </span>
                        )}
                        {emailLog && (
                          <span
                            title={emailLog.error ? `${emailLog.message} (${emailLog.error})` : emailLog.message}
                            className={cn(
                              'inline-flex items-center gap-1 font-sans text-[11px] font-semibold',
                              emailLog.status === 'sent'
                                ? 'text-ll-success'
                                : emailLog.status === 'failed'
                                  ? 'text-ll-danger'
                                  : 'text-ll-muted',
                            )}
                          >
                            <Mail className="w-3 h-3" />
                            {emailLog.status === 'sent'
                              ? 'Email triggered'
                              : emailLog.status === 'failed'
                                ? 'Email failed'
                                : emailLog.status === 'skipped'
                                  ? 'Email paused'
                                  : 'Make not set'}
                          </span>
                        )}
                        {rem.attachment_name && rem.attachment_path && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await openAttachment(rem);
                              } catch (err) {
                                pushToast({ kind: 'error', title: 'Could not open file', description: (err as Error).message });
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-ll-surface-elevated border border-ll-border font-sans text-[11px] font-semibold text-ll-primary-accessible hover:border-ll-electric"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span className="truncate max-w-[120px]">{rem.attachment_name}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Create/Edit Task Modal */}
      <AnimatePresence>
        {taskModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeTaskModal}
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
                  {editingTask ? 'Edit Task' : 'Create New Task'}
                </h2>
                <button
                  type="button"
                  onClick={closeTaskModal}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-ll-muted hover:text-ll-navy"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {taskError && (
                <div className="mb-3 p-2.5 rounded-xl bg-[var(--ll-danger-bg)] text-xs text-ll-danger">{taskError}</div>
              )}

              <form onSubmit={handleSaveTask} className="space-y-4">
                <div>
                  <label htmlFor="task-title" className="block text-xs font-semibold text-ll-navy mb-1">
                    Task title
                  </label>
                  <input
                    id="task-title"
                    type="text"
                    required
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="e.g., Print exhibition poster"
                    className="ll-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="task-desc" className="block text-xs font-semibold text-ll-navy mb-1">
                    Description (optional)
                  </label>
                  <textarea
                    id="task-desc"
                    rows={2}
                    value={taskDesc}
                    onChange={(e) => setTaskDesc(e.target.value)}
                    placeholder="Notes or checklist details..."
                    className="ll-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="task-priority" className="block text-xs font-semibold text-ll-navy mb-1">
                      Priority
                    </label>
                    <select
                      id="task-priority"
                      value={taskPriority}
                      onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                      className="ll-input w-full px-3 py-2 text-sm"
                    >
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="task-cat" className="block text-xs font-semibold text-ll-navy mb-1">
                      Category
                    </label>
                    <input
                      id="task-cat"
                      type="text"
                      value={taskCategory}
                      onChange={(e) => setTaskCategory(e.target.value)}
                      className="ll-input w-full px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="task-due" className="block text-xs font-semibold text-ll-navy mb-1">
                    Due date &amp; time
                  </label>
                  <input
                    id="task-due"
                    type="datetime-local"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="ll-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <FileAttachmentField
                  label="Attach document / file (optional)"
                  value={taskAttachment}
                  onSelectFile={async (file) => {
                    if (!user) return;
                    setTaskError(null);
                    setAnalyzingTaskFile(true);
                    try {
                      const [uploaded, analysis] = await Promise.all([
                        uploadAttachment(user.id, 'task', file),
                        analyzeUploadedFile(file),
                      ]);
                      if (uploaded.attachment_path) {
                        setStagedTaskAttachments((prev) => [...prev, uploaded.attachment_path!]);
                      }
                      setTaskAttachment(uploaded);
                      setTaskAnalysis(analysis);
                      if (!taskTitle.trim() && analysis.suggestedTitle) setTaskTitle(analysis.suggestedTitle);
                      if (!taskDesc.trim() && analysis.summary) setTaskDesc(analysis.summary);
                    } catch (err) {
                      setTaskError((err as Error).message);
                    } finally {
                      setAnalyzingTaskFile(false);
                    }
                  }}
                  onOpenFile={taskAttachment ? () => handleOpenPreview(taskAttachment) : undefined}
                  onRemoveFile={async () => {
                    setTaskAttachment(null);
                    setTaskAnalysis(null);
                  }}
                />

                <FileAnalysisPanel
                  analyzing={analyzingTaskFile}
                  analysis={taskAnalysis}
                  applyLabel="Auto-Fill Task Fields"
                  onApplyToForm={(analysis) => {
                    if (analysis.suggestedTitle) setTaskTitle((prev) => prev || analysis.suggestedTitle!);
                    if (analysis.summary) setTaskDesc((prev) => prev || analysis.summary);
                    pushToast({ kind: 'success', title: 'Auto-filled task from file analysis' });
                  }}
                  onDismiss={() => setTaskAnalysis(null)}
                />

                <div className="flex justify-end gap-2 pt-3 border-t border-ll-border">
                  <button
                    type="button"
                    onClick={closeTaskModal}
                    className="px-4 py-2 rounded-xl border border-ll-border text-sm font-semibold text-ll-navy"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingTask}
                    className="ll-btn-primary px-5 py-2 rounded-xl text-sm font-semibold"
                  >
                    {savingTask ? 'Saving...' : 'Save Task'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Create Reminder Modal */}
      <AnimatePresence>
        {remModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeReminderModal}
              className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              className="relative z-10 w-full max-w-md max-h-[90vh] overflow-y-auto ll-glass-card-strong p-6"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display font-bold text-lg text-ll-navy">Schedule Reminder</h2>
                <button
                  type="button"
                  onClick={closeReminderModal}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-ll-muted hover:text-ll-navy"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {remError && (
                <div className="mb-3 p-2.5 rounded-xl bg-[var(--ll-danger-bg)] text-xs text-ll-danger">{remError}</div>
              )}

              <form onSubmit={handleSaveReminder} className="space-y-4">
                <div>
                  <label htmlFor="rem-title" className="block text-xs font-semibold text-ll-navy mb-1">
                    Reminder title
                  </label>
                  <input
                    id="rem-title"
                    type="text"
                    required
                    value={remTitle}
                    onChange={(e) => setRemTitle(e.target.value)}
                    placeholder="e.g., Pay electricity bill"
                    className="ll-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="rem-dt" className="block text-xs font-semibold text-ll-navy mb-1">
                    Remind at (future date &amp; time)
                  </label>
                  <input
                    id="rem-dt"
                    type="datetime-local"
                    required
                    value={remDateTime}
                    onChange={(e) => setRemDateTime(e.target.value)}
                    className="ll-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="rem-rec" className="block text-xs font-semibold text-ll-navy mb-1">
                      Recurrence
                    </label>
                    <select
                      id="rem-rec"
                      value={remRecurrence}
                      onChange={(e) => setRemRecurrence(e.target.value as ReminderRecurrence)}
                      className="ll-input w-full px-3 py-2 text-sm"
                    >
                      <option value="none">One-time</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="rem-task" className="block text-xs font-semibold text-ll-navy mb-1">
                      Link task (optional)
                    </label>
                    <select
                      id="rem-task"
                      value={remTaskId}
                      onChange={(e) => setRemTaskId(e.target.value)}
                      className="ll-input w-full px-3 py-2 text-sm"
                    >
                      <option value="">None</option>
                      {tasks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <FileAttachmentField
                  label="Attach file / document (optional)"
                  value={remAttachment}
                  onSelectFile={async (file) => {
                    if (!user) return;
                    setRemError(null);
                    setAnalyzingRemFile(true);
                    try {
                      const [uploaded, analysis] = await Promise.all([
                        uploadAttachment(user.id, 'reminder', file),
                        analyzeUploadedFile(file),
                      ]);
                      if (uploaded.attachment_path) {
                        setStagedRemAttachments((prev) => [...prev, uploaded.attachment_path!]);
                      }
                      setRemAttachment(uploaded);
                      setRemAnalysis(analysis);
                      if (!remTitle.trim() && analysis.suggestedTitle) setRemTitle(analysis.suggestedTitle);
                      if (!remDesc.trim() && analysis.summary) setRemDesc(analysis.summary);
                    } catch (err) {
                      setRemError((err as Error).message);
                    } finally {
                      setAnalyzingRemFile(false);
                    }
                  }}
                  onOpenFile={remAttachment ? () => handleOpenPreview(remAttachment) : undefined}
                  onRemoveFile={async () => {
                    setRemAttachment(null);
                    setRemAnalysis(null);
                  }}
                />

                <FileAnalysisPanel
                  analyzing={analyzingRemFile}
                  analysis={remAnalysis}
                  applyLabel="Auto-Fill Reminder Fields"
                  onApplyToForm={(analysis) => {
                    if (analysis.suggestedTitle) setRemTitle((prev) => prev || analysis.suggestedTitle!);
                    if (analysis.summary) setRemDesc((prev) => prev || analysis.summary);
                    pushToast({ kind: 'success', title: 'Auto-filled reminder from file analysis' });
                  }}
                  onDismiss={() => setRemAnalysis(null)}
                />

                <div className="flex justify-end gap-2 pt-3 border-t border-ll-border">
                  <button
                    type="button"
                    onClick={closeReminderModal}
                    className="px-4 py-2 rounded-xl border border-ll-border text-sm font-semibold text-ll-navy"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingRem}
                    className="ll-btn-primary px-5 py-2 rounded-xl text-sm font-semibold"
                  >
                    {savingRem ? 'Scheduling...' : 'Save Reminder'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.kind === 'reminder' ? 'reminder' : 'task'}?`}
        description={`Are you sure you want to delete "${deleteTarget?.title ?? ''}"?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleConfirmDelete}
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
