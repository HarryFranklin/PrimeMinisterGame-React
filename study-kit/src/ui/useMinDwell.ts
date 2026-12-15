'use client';
import { useEffect, useState } from 'react';
import { isStudyTestMode } from '../session';

/**
 * Minimum time on a screen. Returns the milliseconds still to wait (0 = ready).
 * Counts only while the tab is visible, restarts when `screenKey` changes, and
 * is always 0 in test mode. Use it to disable a Next/Continue button:
 *   const wait = useMinDwell(MIN_TIMES.slideMs, slide);
 *   <button disabled={wait > 0}>{waitLabel('Next', wait)}</button>
 */
export function useMinDwell(ms: number, screenKey: unknown = null): number {
  const off = isStudyTestMode() || ms <= 0;
  const [key, setKey] = useState<unknown>(screenKey);
  const [seen, setSeen] = useState(0);
  // New screen: start again (React's "adjust state while rendering" pattern)
  if (key !== screenKey) {
    setKey(screenKey);
    setSeen(0);
  }
  const done = off || seen >= ms;
  useEffect(() => {
    if (done) return;
    const STEP = 250;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setSeen((s) => s + STEP);
    }, STEP);
    return () => window.clearInterval(id);
  }, [done, screenKey]);
  return done ? 0 : Math.max(0, ms - seen);
}

/** A button label with the seconds left, e.g. "Next (4)". */
export function waitLabel(label: string, waitMs: number): string {
  return waitMs > 0 ? `${label} (${Math.ceil(waitMs / 1000)})` : label;
}
