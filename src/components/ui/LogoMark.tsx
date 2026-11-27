import { cn } from '@/lib/utils';

export function LogoMark({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <defs>
        <linearGradient id="ll-logo-grad" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#005CAD" />
          <stop offset="52%" stopColor="#378BEE" />
          <stop offset="100%" stopColor="#55C8FF" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#ll-logo-grad)" />
      <circle
        cx="32"
        cy="32"
        r="19"
        stroke="#8BDFFF"
        strokeOpacity="0.7"
        strokeWidth="2.8"
        strokeDasharray="92 26"
        strokeLinecap="round"
      />
      <path
        d="M34.5 17.5L22.5 34h8.2l-1.8 12.5L41.5 29.5h-8.3l1.3-12z"
        fill="#FFFFFF"
        stroke="#005CAD"
        strokeOpacity="0.2"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AiOrbAvatar({ size = 'md', pulse = true }: { size?: 'sm' | 'md' | 'lg'; pulse?: boolean }) {
  const dims = size === 'lg' ? 'w-16 h-16' : size === 'sm' ? 'w-8 h-8' : 'w-11 h-11';
  const iconDims = size === 'lg' ? 'w-8 h-8' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  return (
    <div
      className={cn(
        'relative rounded-full flex items-center justify-center bg-electric-gradient text-white ring-2 ring-ll-accent/60 shrink-0',
        pulse && 'animate-orb',
        dims,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" fill="none" className={iconDims}>
        <circle cx="18" cy="18" r="14" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.75" strokeDasharray="64 20" />
        <path d="M19.5 8.5L12.5 19h5l-1 8.5L23.5 17h-5l1-8.5z" fill="#FFFFFF" />
      </svg>
    </div>
  );
}

export function LoopPatternBackdrop({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 800 400"
      fill="none"
      className={cn('pointer-events-none select-none opacity-45 dark:opacity-20', className)}
    >
      <defs>
        <linearGradient id="loop-stroke" x1="0" y1="0" x2="800" y2="400" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#378BEE" stopOpacity="0.22" />
          <stop offset="50%" stopColor="#55C8FF" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#8BDFFF" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <path
        d="M-40 220 C120 60, 280 340, 420 190 C560 40, 680 310, 860 150"
        stroke="url(#loop-stroke)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="400" cy="200" r="145" stroke="url(#loop-stroke)" strokeWidth="1.25" strokeDasharray="10 10" />
      <circle cx="400" cy="200" r="95" stroke="url(#loop-stroke)" strokeWidth="1" />
    </svg>
  );
}
