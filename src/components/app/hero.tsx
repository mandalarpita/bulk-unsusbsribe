"use client";

import type { ReactNode } from "react";

import type { Category } from "@/lib/rules";
import { cn } from "@/lib/utils";
import { Pile, type PileItem } from "./pile";
import { artOf } from "./stamp";

interface Junk extends PileItem {
  line: string;
  category: Category;
}

/** The kind of thing everybody gets. */
const JUNK: Junk[] = (
  [
    ["LAST CHANCE", "shopping", 9, 1.5],
    ["We miss you", "social", 7, 1.35],
    ["40% OFF", "work", 8, 1.2],
    ["Final hours", "news", 6, 1.5],
    ["Weekly digest", "other", 6, 1.45],
    ["SALE", "shopping", 6, 1.1],
    ["You left this behind", "travel", 8, 1.6],
    ["New for you", "finance", 5, 1.3],
    ["Really last chance", "news", 8, 1.6],
    ["Rate your visit", "bills", 5, 1.35],
    ["17 new posts", "social", 6, 1.35],
    ["Don\u2019t miss out", "travel", 6, 1.4],
    ["FREE SHIPPING", "finance", 7, 1.5],
    ["One day only", "work", 6, 1.35],
    ["Still thinking about it?", "bills", 7, 1.6],
    ["Extended by popular demand", "shopping", 9, 1.6],
    ["Trending now", "other", 5, 1.35],
    ["Happy half-birthday", "social", 7, 1.5],
    ["Final final hours", "work", 7, 1.5],
    ["Your cart is lonely", "finance", 6, 1.45],
  ] as const
).map(([line, category, weight, ratio]) => ({ key: line, line, category, weight, ratio }));

/** Opening screens: big words over a heap of junk mail you can throw around. */
export function Hero({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="relative -mx-4 -mt-4 -mb-6 flex flex-1 flex-col sm:-mx-7">
      <Pile
        items={JUNK}
        fill={0.27}
        min={58}
        max={210}
        className="absolute! inset-0 min-h-[44rem] sm:min-h-[36rem]"
        render={({ line, category }) => (
          <span className="stamp @container block size-full">
            <span className={cn("absolute inset-[9px] grid place-items-center overflow-hidden p-[4cqw] text-center", artOf(category))}>
              <span className="display text-[17cqw] text-balance">{line}</span>
            </span>
          </span>
        )}
      />
      {/* Only the words and buttons catch the pointer, so the pile stays playable around them. */}
      <div className="pointer-events-none relative min-h-[44rem] px-4 pt-8 sm:min-h-[36rem] sm:px-7 sm:pt-[7vh] [&_:is(a,button,label,summary,[data-slot=alert])]:pointer-events-auto">
        <h1 tabIndex={-1} className="display max-w-[19ch] text-[clamp(3.6rem,min(10vw,15vh),8.5rem)] text-balance outline-none">
          {title}
        </h1>
        {children}
      </div>
    </div>
  );
}
