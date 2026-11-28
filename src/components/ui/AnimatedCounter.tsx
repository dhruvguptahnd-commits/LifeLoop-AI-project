import { useEffect, useState } from 'react';
import { animate } from 'framer-motion';

interface AnimatedCounterProps {
  value: number;
  formatter?: (n: number) => string;
  duration?: number;
}

/**
 * Smoothly interpolates numeric KPI values from 0 or previous value to target value.
 */
export function AnimatedCounter({ value, formatter, duration = 0.65 }: AnimatedCounterProps) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const controls = animate(display, value, {
      duration,
      ease: 'easeOut',
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => controls.stop();
    // Only animate when target `value` changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration]);

  return <>{formatter ? formatter(display) : Math.round(display)}</>;
}
