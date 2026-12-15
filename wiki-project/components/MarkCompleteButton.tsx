'use client';

import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useTelemetrySession } from '@/context/TelemetryContext';
import { useCompletion } from '@/context/CompletionContext';
import { recordPageComplete } from '@/lib/telemetry';
import { addReadMs, getReadMs } from '@/lib/completion';
import { MIN_TIMES, readMs, waitLabel, isStudyTestMode } from '@study';

/**
 * "Mark as Complete" for a wiki page. Two conditions, so a page can't be ticked
 * off unread (off in test mode):
 *  1. Reading time: the page's total visible time, added up over every visit and
 *     kept across reloads, reaches a fast skim of its words (600 words/min,
 *     20 s to 3 min; study-kit MIN_TIMES).
 *  2. The reader has scrolled to the end of the page (this button has been on
 *     screen), once per visit.
 */
export default function MarkCompleteButton({ slug, words = 0 }: { slug: string; /** Page length, for the minimum reading time. */ words?: number }) {
  const telemetry = useTelemetrySession();
  const { completed, completePage } = useCompletion();
  const session = telemetry?.session;
  const isDone = Boolean(completed[slug]);
  const [off] = useState(() => isStudyTestMode());
  const needMs = off ? 0 : readMs(words, MIN_TIMES.wikiMinMs, MIN_TIMES.wikiMaxMs);

  // 1. Reading time, added up over visits
  const [readSoFar, setReadSoFar] = useState(0);
  const [loadedSlug, setLoadedSlug] = useState<string | null>(null);
  useEffect(() => {
    if (isDone) return;
    const STEP = 500;
    let pending = 0;
    // The stored total, read once per page (after mount: localStorage isn't there on the server)
    const start = window.setTimeout(() => {
      setReadSoFar(getReadMs(slug));
      setLoadedSlug(slug);
    }, 0);
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      pending += STEP;
      // Save every 2 s, so a reload loses at most that much
      if (pending >= 2000) {
        setReadSoFar(addReadMs(slug, pending));
        pending = 0;
      } else {
        setReadSoFar((ms) => ms + STEP);
      }
    }, STEP);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(id);
      if (pending) addReadMs(slug, pending);
    };
  }, [slug, isDone]);
  const wait = isDone || loadedSlug !== slug ? (isDone ? 0 : needMs) : Math.max(0, needMs - readSoFar);

  // 2. Scrolled to the end: this button has been on screen during this visit
  const ref = useRef<HTMLButtonElement>(null);
  const [endSlug, setEndSlug] = useState<string | null>(null);
  useEffect(() => {
    if (off || isDone || !ref.current) return;
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setEndSlug(slug);
    }, { threshold: 0.5 });
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, [slug, off, isDone]);
  const reachedEnd = off || endSlug === slug;

  const locked = !isDone && (wait > 0 || !reachedEnd);
  const handleClick = () => {
    if (isDone || !session || locked) return;
    completePage(slug);
    recordPageComplete(slug);
  };

  return (
    <button
      ref={ref}
      onClick={handleClick}
      disabled={isDone || locked}
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
        isDone
          ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 cursor-default'
          : locked
            ? 'bg-indigo-600/50 text-white cursor-default'
            : 'bg-indigo-600 text-white hover:bg-indigo-700'
      }`}
    >
      <Check size={16} />
      {isDone ? 'Marked as Complete' : waitLabel('Mark as Complete', wait)}
    </button>
  );
}
