import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  variant?: 'tasks' | 'shopping' | 'bills' | 'reminders';
  className?: string;
}

export function EmptyState({ title, description, action, variant = 'tasks', className }: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn(
        'relative overflow-hidden rounded-ll-lg border border-dashed border-ll-border bg-ll-bg-2/40 px-6 py-10 text-center flex flex-col items-center justify-center gap-3',
        className,
      )}
    >
      <motion.svg
        viewBox="0 0 120 88"
        fill="none"
        className="w-24 h-18"
        aria-hidden="true"
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.1, type: 'spring', stiffness: 200, damping: 20 }}
      >
        <defs>
          <linearGradient id="empty-grad" x1="16" y1="12" x2="104" y2="76" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#378BEE" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#55C8FF" stopOpacity="0.45" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="44" rx="46" ry="30" stroke="url(#empty-grad)" strokeWidth="2" strokeDasharray="6 6" />
        <rect x="34" y="22" width="52" height="44" rx="12" fill="url(#empty-grad)" stroke="#378BEE" strokeOpacity="0.4" />
        {variant === 'shopping' ? (
          <path d="M48 38h24l-2.5 16h-19L48 38zm6-6a6 6 0 0112 0" stroke="#005CAD" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        ) : variant === 'bills' ? (
          <path d="M49 34h22M49 44h16M49 54h10" stroke="#005CAD" strokeWidth="2.4" strokeLinecap="round" />
        ) : variant === 'reminders' ? (
          <path d="M60 32v13l8 5" stroke="#005CAD" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d="M49 45l7 7 15-15" stroke="#005CAD" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </motion.svg>
      <div className="max-w-sm">
        <h3 className="font-display font-semibold text-base text-ll-navy">{title}</h3>
        <p className="text-sm text-ll-muted mt-1">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </motion.div>
  );
}
