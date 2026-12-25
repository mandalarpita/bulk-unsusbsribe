"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const CATCH_UP_MS = 1000;

/**
 * Results arrive about five at a time, once a second. This counts through them
 * one by one, so the number never jumps.
 */
export function useCounter(target: number): number {
  const [shown, setShown] = useState(target);
  const latest = useRef(target);
  useEffect(() => {
    const from = latest.current;
    if (from === target) return;
    // A new batch or saved results: nothing to count through.
    const steps = target > from && target - from < 60 ? target - from : 1;
    const jump = steps === 1;
    let step = 0;
    const next = () => {
      step++;
      latest.current = jump ? target : from + step;
      setShown(latest.current);
      if (step >= steps) clearInterval(timer);
    };
    const timer = setInterval(next, jump ? 0 : CATCH_UP_MS / steps);
    return () => clearInterval(timer);
  }, [target]);
  return shown;
}

/** Counts up in place. For small numbers. */
export function Count({ value, className }: { value: number; className?: string }) {
  return <span className={`tabular-nums ${className}`}>{useCounter(value).toLocaleString("en")}</span>;
}

/** A number whose digits roll over, like a mileage counter. */
export function Counter({ value, className }: { value: number; className?: string }) {
  const text = useCounter(value).toLocaleString("en");
  return (
    <span className={cn("tabular-nums", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex items-baseline leading-none">
        {[...text].map((character, i) => {
          const place = text.length - i;
          if (character === ",") return <span key={place}>,</span>;
          return (
            <span key={place} className="inline-flex h-[1em] w-[1ch] justify-center [clip-path:inset(0)]">
              <span className="digits" style={{ transform: `translateY(-${character}em)` }} />
            </span>
          );
        })}
      </span>
    </span>
  );
}
