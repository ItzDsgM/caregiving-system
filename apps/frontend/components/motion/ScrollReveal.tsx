'use client';

import React, { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '@/lib/motion';

export interface ScrollRevealProps {
  children: React.ReactNode;
  index?: number;
  className?: string;
  rootMargin?: string;
}

/**
 * Revela progresivamente elementos cuando entran en el viewport al hacer scroll.
 * Bajo `prefers-reduced-motion: reduce`, `.cc-scroll-item` permanece visible en CSS sin transición.
 */
export function ScrollReveal({
  children,
  index = 0,
  className = '',
  rootMargin = '0px 0px -36px 0px',
}: Readonly<ScrollRevealProps>) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      const rafId = requestAnimationFrame(() => setIsVisible(true));
      return () => cancelAnimationFrame(rafId);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.12, rootMargin },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin]);

  return (
    <div
      ref={ref}
      data-visible={isVisible ? 'true' : 'false'}
      style={{ '--sibling-index': index } as React.CSSProperties}
      className={`cc-scroll-item ${className}`.trim()}
    >
      {children}
    </div>
  );
}
