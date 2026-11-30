import { motion } from 'framer-motion';

/**
 * Lightweight 3D floating geometric elements in CSS preserve-3d space for ambient depth.
 */
export function Floating3DBackdrop() {
  return (
    <div
      aria-hidden="true"
      style={{ perspective: '900px' }}
      className="fixed inset-0 overflow-hidden pointer-events-none z-0"
    >
      {/* Floating 3D Wireframe Ring (Top Right) */}
      <motion.div
        animate={{
          rotateX: [58, 66, 58],
          rotateY: [-18, 12, -18],
          rotateZ: [0, 360],
          y: [0, -14, 0],
        }}
        transition={{
          rotateZ: { duration: 26, repeat: Infinity, ease: 'linear' },
          default: { duration: 10, repeat: Infinity, ease: 'easeInOut' },
        }}
        style={{ transformStyle: 'preserve-3d' }}
        className="hidden md:block absolute top-20 right-[8%] w-48 h-48 rounded-full border border-ll-electric/25 shadow-[0_0_40px_rgba(85,200,255,0.12)]"
      >
        <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-ll-electric/60 blur-[1px]" />
      </motion.div>

      {/* Floating 3D Tilted Diamond Prism (Bottom Left) */}
      <motion.div
        animate={{
          rotateX: [35, 50, 35],
          rotateY: [25, -20, 25],
          rotateZ: [45, 405],
          y: [0, 16, 0],
        }}
        transition={{
          rotateZ: { duration: 34, repeat: Infinity, ease: 'linear' },
          default: { duration: 12, repeat: Infinity, ease: 'easeInOut' },
        }}
        style={{ transformStyle: 'preserve-3d' }}
        className="hidden lg:block absolute bottom-24 left-[18%] w-28 h-28 rounded-3xl border border-ll-primary/20 bg-ll-electric/[0.04] backdrop-blur-[2px]"
      />
    </div>
  );
}
