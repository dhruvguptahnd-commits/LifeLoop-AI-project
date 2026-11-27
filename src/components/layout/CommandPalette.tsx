import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckSquare,
  LayoutDashboard,
  Plus,
  Receipt,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import type { Bill, ShoppingItem, Task } from '@/types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  tasks: Task[];
  shoppingItems: ShoppingItem[];
  bills: Bill[];
}

export function CommandPalette({ open, onClose, tasks, shoppingItems, bills }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nav = [
      { id: 'nav-dash', label: 'Go to Dashboard', hint: 'Overview & daily loop', to: '/dashboard', icon: LayoutDashboard },
      { id: 'nav-tasks', label: 'Go to Tasks & Reminders', hint: 'Manage schedule', to: '/tasks', icon: CheckSquare },
      { id: 'nav-shop', label: 'Go to Shopping List', hint: 'Groceries & supplies', to: '/shopping', icon: ShoppingBag },
      { id: 'nav-bills', label: 'Go to Bills & Expenses', hint: 'Analytics & payments', to: '/bills', icon: Receipt },
      { id: 'nav-ai', label: 'Open AI Assistant', hint: 'Gemini natural-language copilot', to: '/assistant', icon: Sparkles },
      { id: 'nav-settings', label: 'Open Settings', hint: 'Preferences & integrations', to: '/settings', icon: Settings },
      { id: 'act-task', label: 'Quick Action: New Task', hint: 'Create task', to: '/tasks?new=task', icon: Plus },
      { id: 'act-rem', label: 'Quick Action: New Reminder', hint: 'Schedule reminder', to: '/tasks?new=reminder', icon: Plus },
      { id: 'act-bill', label: 'Quick Action: New Bill', hint: 'Log expense', to: '/bills?new=bill', icon: Plus },
    ];

    const matchingNav = nav.filter(
      (n) => !q || n.label.toLowerCase().includes(q) || n.hint.toLowerCase().includes(q),
    );

    const matchingEntities = q
      ? [
          ...tasks
            .filter((t) => t.title.toLowerCase().includes(q))
            .slice(0, 4)
            .map((t) => ({
              id: `t-${t.id}`,
              label: t.title,
              hint: `Task · ${t.completed ? 'Completed' : t.priority.toUpperCase()}`,
              to: '/tasks',
              icon: CheckSquare,
            })),
          ...shoppingItems
            .filter((s) => s.name.toLowerCase().includes(q))
            .slice(0, 3)
            .map((s) => ({
              id: `s-${s.id}`,
              label: s.name,
              hint: `Shopping · x${s.quantity}`,
              to: '/shopping',
              icon: ShoppingBag,
            })),
          ...bills
            .filter((b) => b.title.toLowerCase().includes(q))
            .slice(0, 3)
            .map((b) => ({
              id: `b-${b.id}`,
              label: b.title,
              hint: `Bill · ${b.paid ? 'Paid' : 'Unpaid'}`,
              to: '/bills',
              icon: Receipt,
            })),
        ]
      : [];

    return [...matchingNav, ...matchingEntities];
  }, [query, tasks, shoppingItems, bills]);

  const go = (to: string) => {
    onClose();
    navigate(to);
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] p-4" role="dialog" aria-modal="true" aria-label="Command palette">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 w-full max-w-xl ll-glass-card-strong overflow-hidden border border-ll-electric/45"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-ll-border">
              <Search className="w-4 h-4 text-ll-primary-accessible shrink-0" aria-hidden="true" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a command, page, task, or bill..."
                className="flex-1 bg-transparent text-sm text-ll-navy placeholder:text-ll-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close command palette"
                className="p-1 rounded-lg text-ll-muted hover:text-ll-navy"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {items.length === 0 ? (
                <p className="text-sm text-ll-muted text-center py-8">No matching commands or records.</p>
              ) : (
                items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => go(item.to)}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-ll-bg-2 transition-colors"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-ll-bg-2 text-ll-primary-accessible flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span className="font-medium text-sm text-ll-navy truncate">{item.label}</span>
                      </span>
                      <span className="text-xs text-ll-muted shrink-0">{item.hint}</span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
