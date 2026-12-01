'use client';

import React, { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '@/lib/motion';

export interface AnimatedNumberProps {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  className?: string;
}

const defaultFormatter = (n: number) => n.toLocaleString('es-CO');

export function AnimatedNumber({
  value,
  format = defaultFormatter,
  duration = 550,
  className = '',
}: Readonly<AnimatedNumberProps>) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const previousValueRef = useRef<number | null>(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const fromValue = previousValueRef.current ?? 0;
    previousValueRef.current = value;

    if (prefersReducedMotion() || fromValue === value) {
      el.textContent = format(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      const current = Math.round(fromValue + (value - fromValue) * eased);
      el.textContent = format(current);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration, format]);

  const finalFormatted = format(value);

  return (
    <>
      <span
        ref={spanRef}
        aria-hidden="true"
        className={`font-mono tabular-nums ${className}`}
      >
        {finalFormatted}
      </span>
      <span className="sr-only">{finalFormatted}</span>
    </>
  );
}
