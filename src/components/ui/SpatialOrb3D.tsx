import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface SpatialOrb3DProps {
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-11 h-11',
  md: 'w-16 h-16',
  lg: 'w-24 h-24',
};

/**
 * Pure CSS 3D gyroscope orb with multi-axis rotating orbital rings and luminous plasma core.
 */
export function SpatialOrb3D({ size = 'md', active = false, className }: SpatialOrb3DProps) {
  const speed = active ? 3.5 : 8;

  return (
    <div
      aria-hidden="true"
      style={{ perspective: '600px' }}
      className={cn('relative flex items-center justify-center shrink-0 select-none', SIZE_MAP[size], className)}
    >
      {/* Glowing Core Sphere */}
      <motion.div
        animate={{ scale: active ? [1, 1.16, 1] : [1, 1.06, 1] }}
        transition={{ duration: active ? 1.1 : 2.6, repeat: Infinity, ease: 'easeInOut' }}
        className="w-[42%] h-[42%] rounded-full bg-electric-gradient shadow-[0_0_24px_rgba(85,200,255,0.75)] relative z-10"
      >
        <div className="absolute inset-1 rounded-full bg-white/40 blur-[1px]" />
      </motion.div>

      {/* Outer Ring 1 (Tilted X/Y) */}
      <motion.div
        animate={{ rotateZ: 360 }}
        transition={{ duration: speed, repeat: Infinity, ease: 'linear' }}
        style={{ transform: 'rotateX(68deg) rotateY(-18deg)', transformStyle: 'preserve-3d' }}
        className="absolute inset-0 rounded-full border-[1.5px] border-ll-electric/75 shadow-[0_0_12px_rgba(85,200,255,0.35)]"
      >
        <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-ll-accent shadow-[0_0_8px_#55C8FF]" />
      </motion.div>

      {/* Middle Ring 2 (Opposite Inclination) */}
      <motion.div
        animate={{ rotateZ: -360 }}
        transition={{ duration: speed * 1.25, repeat: Infinity, ease: 'linear' }}
        style={{ transform: 'rotateX(62deg) rotateY(42deg)', transformStyle: 'preserve-3d' }}
        className="absolute inset-[10%] rounded-full border-[1.5px] border-ll-primary/70"
      >
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#FFFFFF]" />
      </motion.div>

      {/* Inner Ring 3 (Polar Axis) */}
      <motion.div
        animate={{ rotateY: 360 }}
        transition={{ duration: speed * 1.6, repeat: Infinity, ease: 'linear' }}
        style={{ transformStyle: 'preserve-3d' }}
        className="absolute inset-[18%] rounded-full border border-dashed border-ll-accent/65"
      />
    </div>
  );
}
