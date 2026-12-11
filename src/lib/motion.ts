import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';
const STORAGE_KEY = 'magnus:fx';

/** True when the viewer asked for reduced motion or switched effects to low. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.(QUERY).matches || document.documentElement.dataset.fx === 'low';
}
function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-fx'] });
  return () => {
    media.removeEventListener('change', onChange);
    observer.disconnect();
  };
}
/** For effects driven from script (counters, canvas, the marquee). CSS effects are switched off by CSS. */
export const useReducedMotion = (): boolean => useSyncExternalStore(subscribe, prefersReducedMotion, () => false);

/**
 * How much decoration a person wants. `normal` is the default: calm, with no scanlines. `full` adds
 * the scanlines, corner brackets on every panel and glowing headings (tokens.css, effects.css).
 * `low` also stops every looping effect.
 */
export type FxLevel = 'low' | 'normal' | 'full';
export const FX_LEVELS: readonly FxLevel[] = ['normal', 'full', 'low'];
export const fxLevel = (): FxLevel => {
  const value = typeof document === 'undefined' ? undefined : document.documentElement.dataset.fx;
  return value === 'low' || value === 'full' ? value : 'normal';
};
export function setFxLevel(level: FxLevel): void {
  if (level === 'normal') delete document.documentElement.dataset.fx;
  else document.documentElement.dataset.fx = level;
  try {
    localStorage.setItem(STORAGE_KEY, level);
  } catch {
    // Storage blocked: it still applies to this page view.
  }
}
function subscribeLevel(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-fx'] });
  return () => observer.disconnect();
}
export const useFxLevel = (): FxLevel => useSyncExternalStore(subscribeLevel, fxLevel, () => 'normal');

export function applyStoredFxLevel(): void {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'low' || stored === 'full') document.documentElement.dataset.fx = stored;
    else delete document.documentElement.dataset.fx;
  } catch {
    // Storage blocked: keep the default.
  }
}
/** Looping effects off, or back on. Leaves `full` for `low` like any other level. */
export function toggleFxLevel(): 'low' | 'normal' {
  const next = fxLevel() === 'low' ? 'normal' : 'low';
  setFxLevel(next);
  return next;
}
