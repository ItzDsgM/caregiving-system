import React, { ViewTransition } from 'react';

const NAV_TRANSITION_MAP = {
  'nav-forward': 'nav-forward',
  'nav-back': 'nav-back',
  default: 'none',
} as const;

export interface PageTransitionProps {
  children: React.ReactNode;
}

/**
 * Envuelve el contenido de cada `page.tsx` que participa en navegación direccional.
 * NUNCA colocar en `layout.tsx` (los layouts persisten entre rutas y no disparan enter/exit).
 */
export function PageTransition({ children }: Readonly<PageTransitionProps>) {
  return (
    <ViewTransition
      enter={NAV_TRANSITION_MAP}
      exit={NAV_TRANSITION_MAP}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
