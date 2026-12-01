// apps/frontend/lib/motion.ts
let supportsDisplayTransition: boolean | undefined;

export function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText =
    'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
    canTransitionDisplay()
  );
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export async function waitForAnimations(
  el: Element,
  subtree = true,
): Promise<void> {
  if (typeof el.getAnimations !== 'function') return;
  const animations = el.getAnimations({ subtree });
  if (animations.length === 0) return;
  await Promise.race([
    Promise.allSettled(animations.map((a) => a.finished)),
    new Promise((resolve) => setTimeout(resolve, 1800)),
  ]);
}

export async function closeTopLayer(
  el: HTMLDialogElement | HTMLElement,
): Promise<void> {
  if (!supportsTopLayerExit()) {
    el.setAttribute('data-closing', '');
    await waitForAnimations(el, true);
    if (!el.hasAttribute('data-closing')) return;
    el.removeAttribute('data-closing');
  }
  if (el instanceof HTMLDialogElement) {
    if (el.open) el.close();
  } else if (typeof el.hidePopover === 'function') {
    el.hidePopover();
  }
  await waitForAnimations(el, true);
}

export async function playExitAnimation(
  el: HTMLElement | null,
): Promise<void> {
  if (!el) return;
  el.setAttribute('data-leaving', '');
  await waitForAnimations(el, false);
}

export function moveFocusToAdjacentItem(
  itemEl: HTMLElement | null,
  containerEl?: HTMLElement | null,
): void {
  if (!itemEl || typeof document === 'undefined') return;
  if (!itemEl.contains(document.activeElement)) return;

  const target =
    itemEl.nextElementSibling?.querySelector<HTMLElement>(
      'button:not(:disabled), a[href], [tabindex="0"]',
    ) ??
    itemEl.previousElementSibling?.querySelector<HTMLElement>(
      'button:not(:disabled), a[href], [tabindex="0"]',
    ) ??
    containerEl?.querySelector<HTMLElement>(
      'button:not(:disabled), a[href], [tabindex="0"]',
    );

  target?.focus();
}
