import { cn } from '@/lib/utils';

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn('ll-glass-card p-5 space-y-3', className)} aria-hidden="true">
      <div className="h-4 w-1/3 rounded-full skeleton-shimmer" />
      <div className="h-7 w-1/2 rounded-lg skeleton-shimmer" />
      <div className="h-3 w-3/4 rounded-full skeleton-shimmer" />
    </div>
  );
}
