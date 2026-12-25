"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

// The browser only brings back where the page itself was scrolled, not a part of it.
const places = new Map<string, number>();
let travelled = false;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => (travelled = true));
  // Following a link is not going Back.
  document.addEventListener("click", () => (travelled = false), true);
}

const KEYS: Record<string, (page: number) => number> = {
  ArrowDown: () => 60,
  ArrowUp: () => -60,
  PageDown: (page) => page,
  PageUp: (page) => -page,
  " ": (page) => page,
  Home: () => -Infinity,
  End: () => Infinity,
};

const canScroll = (element: Element) =>
  element.scrollHeight > element.clientHeight && /auto|scroll/.test(getComputedStyle(element).overflowY);

/**
 * The part of a screen that scrolls, while the title and controls stay put. Only
 * when the window has room for that: on a phone the whole page scrolls instead.
 * See `.scroll-area` in globals.css.
 */
export function ScrollArea({
  name,
  resetOn,
  side,
  smooth = false,
  className,
  children,
}: {
  /** Going Back returns to where the area with this name was. */
  name: string;
  /** Back to the top when this changes. */
  resetOn?: string;
  /** What to call it, when it's not the main thing on the screen. Then it only scrolls under the pointer. */
  side?: string;
  smooth?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const area = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (travelled) area.current!.scrollTo?.({ top: places.get(name) ?? 0, behavior: "instant" });
  }, [name]);
  useEffect(() => {
    travelled = false;
  }, []);

  const before = useRef(resetOn);
  useLayoutEffect(() => {
    if (before.current !== resetOn) area.current!.scrollTo?.({ top: 0, behavior: "instant" });
    before.current = resetOn;
  }, [resetOn]);

  // The wheel and keys work over the title and controls too, as on any page.
  useEffect(() => {
    if (side) return;
    const main = document.getElementById("main");
    if (!main) return;
    const wheel = (event: WheelEvent) => {
      const box = area.current!;
      if (event.ctrlKey || !canScroll(box)) return;
      for (let at = event.target as Element | null; at && at !== main; at = at.parentElement) {
        if (at === box || canScroll(at)) return;
      }
      box.scrollBy({ top: event.deltaY * (event.deltaMode === 1 ? 16 : 1), behavior: "instant" });
    };
    const key = (event: KeyboardEvent) => {
      const box = area.current!;
      const target = event.target as Element;
      if (event.metaKey || event.ctrlKey || event.altKey || !KEYS[event.key]) return;
      if (!target.matches("body, main, h1") || !canScroll(box)) return;
      event.preventDefault();
      const by = KEYS[event.key](box.clientHeight * 0.9) * (event.key === " " && event.shiftKey ? -1 : 1);
      box.scrollTo({ top: Math.max(0, Math.min(box.scrollTop + by, box.scrollHeight)) });
    };
    main.addEventListener("wheel", wheel, { passive: true });
    document.addEventListener("keydown", key);
    return () => {
      main.removeEventListener("wheel", wheel);
      document.removeEventListener("keydown", key);
    };
  }, [side]);

  return (
    <div className={cn("scroll-frame", className)}>
      <div
        ref={area}
        // Nothing in it may take focus, and then the keyboard couldn't scroll it.
        {...(side && { tabIndex: 0, role: "region", "aria-label": side })}
        onScroll={(event) => places.set(name, event.currentTarget.scrollTop)}
        className={cn("scroll-area", smooth && "motion-safe:scroll-smooth")}
      >
        <div className="scroll-content">{children}</div>
      </div>
    </div>
  );
}
