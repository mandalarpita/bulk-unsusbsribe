"use client";

import { useEffect, useEffectEvent, useRef, useState, type PointerEvent, type ReactNode } from "react";

import { PileWorld, pieceSizes, type Landing } from "@/lib/pile";
import { cn } from "@/lib/utils";

export interface PileItem {
  key: string;
  /** How much space it takes, compared with the others. */
  weight: number;
  /** Width divided by height. */
  ratio?: number;
  /** For screen readers, when pieces can be opened. */
  label?: string;
}

const CLICK_PX = 6;

/**
 * Things that fall, stack, and can be thrown. Children with `data-zone` catch
 * what lands in them. Without `onOpen` it's a toy, hidden from screen readers.
 */
export function Pile<T extends PileItem>({
  items,
  render,
  onOpen,
  onZone,
  fill = 0.42,
  min = 44,
  max = 190,
  className,
  children,
}: {
  items: T[];
  render: (item: T) => ReactNode;
  onOpen?: (key: string) => void;
  onZone?: (key: string, zone: string, from: Landing) => void;
  fill?: number;
  min?: number;
  max?: number;
  className?: string;
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const world = useRef<PileWorld>(null);
  const elements = useRef(new Map<string, HTMLElement>());
  const press = useRef({ x: 0, y: 0, moved: false });
  const [area, setArea] = useState({ width: 0, height: 0 });
  const land = useEffectEvent((key: string, zone: string, from: Landing) => onZone?.(key, zone, from));

  useEffect(() => {
    const made = new PileWorld(box.current!, (key, zone, from) => land(key, zone, from));
    world.current = made;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setArea({ width: Math.round(width), height: Math.round(height) });
    });
    observer.observe(box.current!);
    return () => {
      observer.disconnect();
      made.destroy();
      world.current = null;
    };
  }, []);

  useEffect(() => {
    const sizes = pieceSizes(items, area, { fill, min, max });
    world.current?.sync(
      area,
      items.map(({ key }, i) => ({ key, size: sizes[i], element: elements.current.get(key)! })),
    );
  }, [items, area, fill, min, max]);

  const handlers = (key: string) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      press.current = { x: event.clientX, y: event.clientY, moved: false };
      world.current?.grab(key, event);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const { x, y } = press.current;
      if (Math.hypot(event.clientX - x, event.clientY - y) > CLICK_PX) press.current.moved = true;
      world.current?.drag(event);
    },
    onPointerUp: () => world.current?.letGo(),
    onPointerCancel: () => world.current?.letGo(),
  });

  return (
    <div ref={box} aria-hidden={onOpen ? undefined : true} className={cn("relative overflow-hidden select-none", className)}>
      {children}
      {items.map((item) => {
        const shared = {
          ref: (element: HTMLElement | null) => {
            if (element) elements.current.set(item.key, element);
            else elements.current.delete(item.key);
          },
          className:
            "invisible absolute top-0 left-0 cursor-grab touch-none select-none will-change-transform active:cursor-grabbing",
          ...handlers(item.key),
        };
        return onOpen ? (
          <button
            key={item.key}
            type="button"
            aria-label={item.label}
            data-details={item.key}
            onClick={() => {
              // A drag also ends in a click.
              if (!press.current.moved) onOpen(item.key);
              press.current.moved = false;
            }}
            {...shared}
          >
            {render(item)}
          </button>
        ) : (
          <div key={item.key} {...shared}>
            {render(item)}
          </div>
        );
      })}
    </div>
  );
}
