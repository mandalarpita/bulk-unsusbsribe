"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { layoutRows, TABS, type Flow, type Tab } from "@/lib/flow";
import { CATEGORY_LABELS, type Category } from "@/lib/rules";
import { cn } from "@/lib/utils";
import { Count } from "./counter";
import { plural } from "./subscription-details";

const HEIGHT = 440;
const COLORS: Record<Category, string> = {
  shopping: "var(--butter)",
  social: "var(--flow-lilac)",
  finance: "var(--flow-mint)",
  work: "var(--flow-sky)",
  news: "var(--flow-peach)",
  travel: "var(--flow-rose)",
  bills: "var(--flow-teal)",
  other: "var(--flow-gray)",
};
const MAX_DOTS = 40;

function Label({ name, count, top, height }: { name: string; count: number; top: number; height: number }) {
  return (
    <div
      className={cn(
        "absolute inset-x-0 flex flex-col justify-center text-sm leading-tight transition-[top,height] duration-900 ease-linear",
        count === 0 && "text-muted-foreground",
      )}
      style={{ top, height }}
    >
      <span className="truncate">{name}</span>
      <Count value={count} className="text-base font-bold" />
    </div>
  );
}

/** Emails flowing from Gmail's tabs into kinds of sender, as they are read. */
export function FlowChart({ flow, live }: { flow: Flow; live: boolean }) {
  const area = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<string | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);

  const { from, to, ribbons } = useMemo(() => {
    const [from, to] = layoutRows(
      [flow.tabs.map((tab) => tab.count), flow.categories.map((category) => category.count)],
      HEIGHT,
    );
    const scale = (row: { bar: number }, count: number) => (count ? row.bar / count : 0);
    const leftEdge = from.map((row) => row.barTop);
    const rightEdge = to.map((row) => row.barTop);
    const ribbons = flow.links.map(({ tab, category, count }) => {
      const a = flow.tabs.findIndex(({ key }) => key === tab);
      const b = flow.categories.findIndex(({ key }) => key === category);
      const thick = count * scale(from[a], flow.tabs[a].count);
      const [y0, y1, mid] = [leftEdge[a], rightEdge[b], width / 2];
      leftEdge[a] += thick;
      rightEdge[b] += thick;
      const [c0, c1] = [y0 + thick / 2, y1 + thick / 2];
      return {
        tab,
        category,
        count,
        shape: `M0 ${y0}C${mid} ${y0} ${mid} ${y1} ${width} ${y1}L${width} ${y1 + thick}C${mid} ${y1 + thick} ${mid} ${y0 + thick} 0 ${y0 + thick}Z`,
        middle: `M0 ${c0}C${mid} ${c0} ${mid} ${c1} ${width} ${c1}`,
      };
    });
    return { from, to, ribbons };
  }, [flow, width]);

  const middleOf = (tab: Tab, category: Category) =>
    ribbons.find((ribbon) => ribbon.tab === tab && ribbon.category === category)!.middle;
  const senders = flow.categories.reduce((sum, category) => sum + category.dots.length, 0);
  const summary = flow.categories
    .filter(({ count }) => count > 0)
    .map(({ key, count }) => `${CATEGORY_LABELS[key]} ${count}`)
    .join(", ");

  return (
    <section className="min-w-0 rounded-3xl bg-card p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-xl font-semibold">Where your mail goes</h2>
        <p aria-hidden className="flex items-center gap-2 text-sm text-muted-foreground max-md:hidden">
          {hovered ?? (
            <>
              <span className="size-2.5 rounded-full bg-butter" /> {plural(senders, "sender")}, bigger means more emails
            </>
          )}
        </p>
      </div>
      <p className="sr-only">Emails by kind of sender: {summary}</p>
      <div aria-hidden className="mt-5 flex gap-3" style={{ height: HEIGHT }} onPointerLeave={() => setHovered(null)}>
        <div className="relative w-22 shrink-0">
          {flow.tabs.map(({ key, count }, i) => (
            <Label key={key} name={TABS[key]} count={count} {...from[i]} />
          ))}
        </div>
        <div ref={area} className="relative min-w-12 flex-1">
          <svg width={width} height={HEIGHT} className="absolute inset-0">
            {from.map((row, i) => (
              <rect key={flow.tabs[i].key} y={row.top} width="2" height={row.height} rx="1" className="flow-move fill-border" />
            ))}
            {ribbons.map(({ tab, category, count, shape }) => (
              <path
                key={`${tab} ${category}`}
                d={shape}
                fill={COLORS[category]}
                className="flow-move opacity-85 hover:opacity-100"
                style={{ d: `path("${shape}")` } as React.CSSProperties}
                onPointerEnter={() =>
                  setHovered(`${TABS[tab]} to ${CATEGORY_LABELS[category]}: ${plural(count, "email")}`)
                }
              />
            ))}
            {to.map((row, i) => (
              <rect
                key={flow.categories[i].key}
                x={Math.max(width - 3, 0)}
                y={row.top}
                width="3"
                height={row.height}
                rx="1.5"
                fill={COLORS[flow.categories[i].key]}
                className="flow-move"
              />
            ))}
          </svg>
          {/* Each envelope is an email that was just read. */}
          {live &&
            width > 0 &&
            flow.latest.map(({ id, tab, category, order }) => (
              <svg
                key={id}
                viewBox="0 0 22 16"
                className="flow-mail pointer-events-none absolute top-0 left-0 h-4 w-[22px]"
                style={{ offsetPath: `path("${middleOf(tab, category)}")`, animationDelay: `${(order % 5) * 0.2}s` }}
              >
                <rect x="1" y="1" width="20" height="14" rx="3" fill="#fff" stroke="#77777f" strokeWidth="1.25" />
                <path d="M2 3l9 6 9-6" fill="none" stroke="#77777f" strokeWidth="1.25" strokeLinejoin="round" />
              </svg>
            ))}
        </div>
        <div className="relative w-22 shrink-0">
          {flow.categories.map(({ key, count }, i) => (
            <Label key={key} name={CATEGORY_LABELS[key]} count={count} {...to[i]} />
          ))}
        </div>
        <div className="relative w-[26%] shrink-0 max-md:hidden">
          {flow.categories.map(({ key, dots }, i) => (
            <div
              key={key}
              className="absolute inset-x-3 transition-[top,height] duration-900 ease-linear"
              style={{ top: to[i].top + 7, height: to[i].height - 14 }}
            >
              {dots.slice(0, MAX_DOTS).map((dot, order) => {
                const size = Math.min(7 + 3 * Math.sqrt(dot.count - 1), 26);
                return (
                  <span
                    key={dot.key}
                    className="flow-dot absolute rounded-full ring-2 ring-card transition-[width,height,margin] duration-500"
                    style={{
                      // Spreads any number of dots evenly, without moving earlier ones.
                      left: `${((0.1 + order * 0.618) % 1) * 100}%`,
                      top: `${((0.5 + order * 0.7549) % 1) * 100}%`,
                      width: size,
                      height: size,
                      margin: -size / 2,
                      background: COLORS[key],
                    }}
                    onPointerEnter={() => setHovered(`${dot.name}: ${plural(dot.count, "email")}`)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
