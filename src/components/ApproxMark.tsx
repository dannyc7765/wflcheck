"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { APPROX_NOTE } from "@/lib/site";

const EDGE = 16; // keep the note at least this far from the screen edges

/** The marker as plain text, for cards in a sideways-scrolling row (the row would cut the note off). */
export function ApproxText() {
  return <span className="text-xs text-muted">approx.</span>;
}

/**
 * The "approx." marker as a real button: a `title` tooltip never shows on phones,
 * where most visitors are. Tap (or Enter/Space) shows APPROX_NOTE in a small popover;
 * a second tap, a tap outside, or Escape closes it.
 *
 * It must not sit inside another link or button (invalid HTML, and the tap would
 * trigger the row). Cards that contain it use a "stretched" link instead: see ItemCard.
 * Don't put it inside an element with `opacity` (or `transform`) either: that creates a
 * stacking context which traps the note under later rows. Fade text with a colour like
 * `text-muted` instead.
 */
export function ApproxMark() {
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const noteRef = useRef<HTMLSpanElement>(null);
  const noteId = useId();

  // The marker can be anywhere on the line (right-aligned prices, a big price on the
  // item page...), so measure the opened note and slide it back inside the screen.
  // Layout effect: runs before paint, so the note never flashes off-screen.
  useLayoutEffect(() => {
    if (!open || !noteRef.current) return;
    const r = noteRef.current.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    let dx = 0;
    if (r.right > vw - EDGE) dx = vw - EDGE - r.right;
    if (r.left + dx < EDGE) dx = EDGE - r.left;
    setShift(dx);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    // z-10 lifts it above a row's stretched link; z-40 while open so the note covers
    // the markers of the rows below it (they'd otherwise paint on top: same layer, later in the page).
    <span ref={ref} className={`relative inline-block align-baseline ${open ? "z-40" : "z-10"}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={noteId}
        aria-label="approx.: what does this mean?"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setShift(0);
          setOpen((o) => !o);
        }}
        // Small text, but padded to a usable tap area.
        className="-my-2 rounded py-2 text-xs font-normal text-muted underline decoration-dotted underline-offset-2"
      >
        approx.
      </button>
      {open && (
        <span
          ref={noteRef}
          id={noteId}
          role="note"
          style={{ transform: `translateX(${shift}px)` }}
          className="absolute top-full left-0 z-30 mt-1 block w-64 max-w-[calc(100vw-2rem)] rounded-lg border-2 border-line bg-raised p-3 text-left text-sm font-normal whitespace-normal shadow-lg"
        >
          {APPROX_NOTE}
        </span>
      )}
    </span>
  );
}
