import React, { useRef, useState } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion';
import { cn } from '@/lib/utils';

interface Tilt3DCardProps {
  children: React.ReactNode;
  className?: string;
  wrapperClassName?: string;
  maxTilt?: number;
  glare?: boolean;
}

/**
 * Interactive 3D perspective card with spring tilt and pointer-tracking holographic glare.
 * Grid column classes (e.g. lg:col-span-6) should be passed via `wrapperClassName` so the
 * outer perspective container participates directly in parent CSS grids.
 */
export function Tilt3DCard({
  children,
  className,
  wrapperClassName,
  maxTilt = 6,
  glare = true,
}: Tilt3DCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState(false);

  const rotateXRaw = useMotionValue(0);
  const rotateYRaw = useMotionValue(0);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(50);

  const rotateX = useSpring(rotateXRaw, { stiffness: 260, damping: 26, mass: 0.5 });
  const rotateY = useSpring(rotateYRaw, { stiffness: 260, damping: 26, mass: 0.5 });
  const glareBg = useMotionTemplate`radial-gradient(280px circle at ${glareX}% ${glareY}%, rgba(85, 200, 255, 0.22), rgba(55, 139, 238, 0.07) 45%, transparent 75%)`;

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (maxTilt <= 0 || e.pointerType === 'touch' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rotateXRaw.set((0.5 - py) * 2 * maxTilt);
    rotateYRaw.set((px - 0.5) * 2 * maxTilt);
    glareX.set(px * 100);
    glareY.set(py * 100);
  };

  const handleLeave = () => {
    setHovered(false);
    rotateXRaw.set(0);
    rotateYRaw.set(0);
  };

  return (
    <div style={{ perspective: '1100px' }} className={cn('transform-gpu', wrapperClassName)}>
      <motion.div
        ref={ref}
        onPointerEnter={() => setHovered(true)}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className={cn('relative ll-3d-bevel h-full', className)}
      >
        {glare && (
          <motion.div
            aria-hidden="true"
            style={{ background: glareBg }}
            animate={{ opacity: hovered ? 1 : 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 rounded-[inherit] pointer-events-none z-20"
          />
        )}
        {children}
      </motion.div>
    </div>
  );
}
