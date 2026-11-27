import { AlertCircle, ArrowUpRight, Minus } from 'lucide-react';
import type { TaskPriority } from '@/types';
import { cn } from '@/lib/utils';

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const config =
    priority === 'high'
      ? {
          label: 'High',
          Icon: AlertCircle,
          classes: 'bg-[var(--ll-danger-bg)] text-ll-danger border-ll-danger/25',
        }
      : priority === 'medium'
        ? {
            label: 'Medium',
            Icon: ArrowUpRight,
            classes: 'bg-[var(--ll-warning-bg)] text-ll-warning border-ll-warning/25',
          }
        : {
            label: 'Low',
            Icon: Minus,
            classes: 'bg-ll-bg-2 text-ll-primary-accessible border-ll-primary/25',
          };

  const { Icon } = config;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-semibold shrink-0',
        config.classes,
      )}
    >
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      <span>{config.label}</span>
    </span>
  );
}
