'use client';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { Policy } from '../../utils/types';

// ============================================================================
// Carrying bills between the in-tray and the folder by hand.
//
// Press and hold a file in the in-tray: its paper lifts out a little. Move while
// holding and the paper comes out into your hand (a smaller copy of the bill that
// follows the pointer). Let go over the folder and it opens out to fill it; let go
// anywhere else and it goes back into its file. The open bill can be picked up off
// the folder the same way and dropped back on the tray. Clicking still works too.
//
// Built on pointer events rather than the browser's drag-and-drop, so it looks and
// behaves the same in every browser (no see-through drag image).
// ============================================================================

/** How far (px) the pointer must move while held down before a press becomes a carry. */
const DRAG_THRESHOLD = 6;
/** Size of the bill in your hand, as a share of the folder's flap. */
const HAND_SCALE = 0.42;

/** Where a bill dropped on the folder starts its opening-out animation (BillPaper's `initial`). */
export type BillEnter = { x: number; y: number; scale: number; rotate: number; opacity: number };
type Spot = 'tray' | 'folder';

/**
 * Press-then-move detection. bind(key, enabled, onGrab) goes on the element. pressedKey is the
 * element being held down that hasn't moved far enough to count as a carry yet (so its paper can
 * lift out a little). A press that turns into a carry is never also counted as a click.
 * Presses on buttons/links inside the element, or on a scrollbar ([data-scroll-area]), are ignored.
 */
export function useHoldToDrag() {
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const dragged = useRef(false);
  const bind = (key: string, enabled: boolean, onGrab: (e: PointerEvent, el: HTMLElement) => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      dragged.current = false;
      if (!enabled || e.button !== 0 || !e.isPrimary) return;
      const t = e.target as HTMLElement;
      if (t.closest('button, a, input, select, textarea') || t.hasAttribute('data-scroll-area')) return;
      const el = e.currentTarget;
      const x0 = e.clientX;
      const y0 = e.clientY;
      setPressedKey(key);
      const move = (ev: PointerEvent) => {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_THRESHOLD) return;
        dragged.current = true;
        stop();
        onGrab(ev, el);
      };
      const stop = () => {
        setPressedKey(null);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', stop);
        window.removeEventListener('pointercancel', stop);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', stop);
      window.addEventListener('pointercancel', stop);
    },
    onClickCapture: (e: React.MouseEvent<HTMLElement>) => {
      if (!dragged.current) return;
      dragged.current = false;
      e.stopPropagation();
      e.preventDefault();
    },
  });
  return { pressedKey, bind };
}

interface Carry {
  policy: Policy;
  from: Spot;
  /** The drop spot the bill is over right now (only the one it can go to), for the highlight. */
  over: Spot | null;
  /** After letting go: flying back or into its file; can't be dropped again. */
  settling: boolean;
  w: number;
  h: number;
  font: string;
}

interface CarryOptions {
  folderRef: React.RefObject<HTMLElement | null>;
  trayRef: React.RefObject<HTMLElement | null>;
  /** Dropped on the folder. Return false to refuse (the bill then goes back to its file). */
  onDropOnFolder: (policy: Policy, enter: BillEnter) => boolean;
  /** The open bill dropped on the tray. Return false to refuse (it goes back on the folder). */
  onDropOnTray: () => boolean;
  /** Draws the bill (full folder size; it is scaled down to sit in your hand). */
  renderBill: (policy: Policy) => React.ReactNode;
}

/**
 * The bill in your hand. grab() starts carrying (from the tray: src = the paper sticking out of
 * its file; from the folder: the open paper). `layer` must be rendered (it portals to <body>).
 */
export function useCarriedBill({ folderRef, trayRef, onDropOnFolder, onDropOnTray, renderBill }: CarryOptions) {
  const [carry, setCarry] = useState<Carry | null>(null);
  const cbs = useRef({ onDropOnFolder, onDropOnTray });
  useEffect(() => {
    cbs.current = { onDropOnFolder, onDropOnTray };
  });

  // The pointer, the bill's scale/tilt/opacity, and where on the bill it is held (0–1 of its
  // width/height). The bill scales and tilts about its top-right corner, like BillPaper, so a
  // dropped bill can carry on from exactly where it is.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sc = useMotionValue(1);
  const rot = useMotionValue(0);
  const op = useMotionValue(1);
  const geo = useRef({ ax: 0.5, ay: 0.1, w: 1, h: 1 });
  const left = useTransform(() => {
    const { ax, w } = geo.current;
    const s = sc.get();
    return px.get() - ax * w * s - w + w * s;
  });
  const top = useTransform(() => py.get() - geo.current.ay * geo.current.h * sc.get());

  const fileRect = (id: string) =>
    document.querySelector(`[data-bill-file="${CSS.escape(id)}"]`)?.getBoundingClientRect() ?? null;

  /** Fly the bill to cover rect R (fading to `opacity`), then let go of it. */
  const settle = (R: DOMRect | null, opacity: number, rotate: number) => {
    setCarry((c) => c && { ...c, over: null, settling: true });
    const t = { duration: 0.28, ease: [0.3, 0.7, 0.3, 1] as const };
    const { ax, ay, w, h } = geo.current;
    const moves = [animate(op, opacity, t), animate(rot, rotate, t)];
    if (R) {
      const s = R.width / w;
      moves.push(animate(sc, s, t), animate(px, R.left + ax * R.width, t), animate(py, R.top + ay * h * s, t));
    }
    Promise.all(moves).then(() => setCarry(null));
  };

  const drop = (policy: Policy, from: Spot, target: Spot | null) => {
    const F = folderRef.current?.getBoundingClientRect();
    if (target === 'folder' && F) {
      // Hand over to BillPaper exactly where the bill is now (its top-right corner and scale)
      const { w } = geo.current;
      const s = sc.get();
      const L = left.get();
      const T = top.get();
      const enter = { x: L + w - F.right, y: T - F.top, scale: (w * s) / F.width, rotate: rot.get(), opacity: 1 };
      if (cbs.current.onDropOnFolder(policy, enter)) {
        setCarry(null);
        return;
      }
      settle(fileRect(policy.id), 0, 0);
      return;
    }
    if (target === 'tray' && cbs.current.onDropOnTray()) {
      settle(fileRect(policy.id), 0, 0);
      return;
    }
    // Not dropped anywhere it can go: back where it came from
    if (from === 'folder') settle(F ?? null, 1, 0.5);
    else settle(fileRect(policy.id), 0, 0);
  };

  const grab = (policy: Policy, from: Spot, ev: PointerEvent, src: DOMRect) => {
    const folder = folderRef.current;
    if (!folder || carry) return;
    const F = folder.getBoundingClientRect();
    const w = F.width;
    const h = F.height;
    const s0 = from === 'folder' ? 1 : src.width / w;
    // Held where it was grabbed, so it starts exactly over the paper it came from
    geo.current = {
      w,
      h,
      ax: Math.min(1, Math.max(0, (ev.clientX - src.left) / src.width)),
      ay: Math.min(1, Math.max(0, (ev.clientY - src.top) / (h * s0))),
    };
    px.set(ev.clientX);
    py.set(ev.clientY);
    sc.set(s0);
    rot.set(from === 'folder' ? 0.5 : 0);
    op.set(from === 'folder' ? 1 : 0.6);
    animate(sc, HAND_SCALE, { type: 'spring', stiffness: 420, damping: 32 });
    animate(rot, -2.5, { duration: 0.25 });
    animate(op, 1, { duration: 0.12 });
    setCarry({ policy, from, over: null, settling: false, w, h, font: getComputedStyle(folder).fontFamily });

    const inside = (r: DOMRect | undefined, x: number, y: number) => !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    const overAt = (x: number, y: number): Spot | null => {
      if (from === 'tray' && inside(folderRef.current?.getBoundingClientRect(), x, y)) return 'folder';
      if (from === 'folder' && inside(trayRef.current?.getBoundingClientRect(), x, y)) return 'tray';
      return null;
    };
    let over: Spot | null = null;
    const move = (e: PointerEvent) => {
      px.set(e.clientX);
      py.set(e.clientY);
      const o = overAt(e.clientX, e.clientY);
      if (o !== over) {
        over = o;
        setCarry((c) => c && { ...c, over: o });
      }
    };
    const up = (e: PointerEvent) => {
      end();
      drop(policy, from, overAt(e.clientX, e.clientY));
    };
    const cancel = () => {
      end();
      drop(policy, from, null);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') cancel(); };
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = 'grabbing';
    const end = () => {
      document.body.style.cursor = prevCursor;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key);
  };

  const layer =
    carry && typeof document !== 'undefined'
      ? createPortal(
          <motion.div
            aria-hidden
            className="pointer-events-none fixed left-0 top-0 z-[1000]"
            style={{ x: left, y: top, scale: sc, rotate: rot, opacity: op, width: carry.w, height: carry.h, transformOrigin: '100% 0%', fontFamily: carry.font }}
          >
            {renderBill(carry.policy)}
          </motion.div>,
          document.body,
        )
      : null;

  return { carry, grab, layer };
}