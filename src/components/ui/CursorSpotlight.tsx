import { useEffect, useState } from 'react';
import { motion, useMotionValue, useScroll, useSpring, useTransform } from 'framer-motion';

/**
 * Ambient radial spotlight that smoothly tracks the user's mouse cursor across the website.
 */
export function CursorSpotlight() {
  const [enabled, setEnabled] = useState(false);
  const mouseX = useMotionValue(-400);
  const mouseY = useMotionValue(-400);

  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 28, mass: 0.5 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 28, mass: 0.5 });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (isCoarse) return;
    setEnabled(true);

    const handleMove = (e: PointerEvent) => {
      mouseX.set(e.clientX - 180);
      mouseY.set(e.clientY - 180);
    };
    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, [mouseX, mouseY]);

  if (!enabled) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ x: smoothX, y: smoothY }}
      className="fixed top-0 left-0 w-[360px] h-[360px] rounded-full pointer-events-none z-50 opacity-35 dark:opacity-25 mix-blend-screen"
    >
      <div
        className="w-full h-full rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(85,200,255,0.45) 0%, rgba(55,139,238,0.18) 45%, rgba(55,139,238,0) 72%)',
        }}
      />
    </motion.div>
  );
}

/**
 * Smooth top scroll-progress bar driven by page scroll position.
 */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 260, damping: 38, mass: 0.3 });
  const scaleX = useTransform(smoothProgress, (v) => Math.min(1, Math.max(0, v)));

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed top-0 left-0 right-0 h-[3px] origin-left bg-electric-gradient z-[70] pointer-events-none"
    />
  );
}
