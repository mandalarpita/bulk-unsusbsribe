"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/** Links to the sections of a long page. The one being read is marked. */
export function PageContents({ sections }: { sections: readonly { id: string; title: string }[] }) {
  const [current, setCurrent] = useState(sections[0].id);

  // The one just clicked stays marked until the reader scrolls, even when it's
  // too close to the end to reach the top.
  const clicked = useRef(false);

  useEffect(() => {
    const mark = () => {
      if (clicked.current) return;
      const area = document.querySelector(".scroll-area");
      const page = area && getComputedStyle(area).overflowY === "auto" ? area : document.documentElement;
      const atEnd = page.scrollTop > 0 && page.scrollTop + page.clientHeight >= page.scrollHeight - 2;
      const reached = sections.filter(
        ({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < window.innerHeight / 3,
      );
      setCurrent((atEnd ? sections.at(-1) : (reached.at(-1) ?? sections[0]))!.id);
    };
    const release = () => {
      clicked.current = false;
    };
    const signs = ["wheel", "touchmove", "keydown", "pointerdown"];
    mark();
    // Scrolling inside a part of the page is only heard on the way down.
    document.addEventListener("scroll", mark, { capture: true, passive: true });
    signs.forEach((sign) => window.addEventListener(sign, release, { passive: true }));
    window.addEventListener("resize", mark);
    return () => {
      document.removeEventListener("scroll", mark, { capture: true });
      signs.forEach((sign) => window.removeEventListener(sign, release));
      window.removeEventListener("resize", mark);
    };
  }, [sections]);

  // In a short window the list scrolls too, so keep the marked one in sight.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const list = nav.current!;
    const link = list.querySelector<HTMLElement>("[aria-current]");
    if (!link || list.scrollHeight <= list.clientHeight) return;
    const [box, item] = [list.getBoundingClientRect(), link.getBoundingClientRect()];
    if (item.top < box.top) list.scrollTop -= box.top - item.top;
    else if (item.bottom > box.bottom) list.scrollTop += item.bottom - box.bottom;
  }, [current]);

  return (
    <nav ref={nav} aria-label="On this page" className="lg:sticky lg:top-19 lg:-ml-3 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto panes:max-h-full panes:pb-6">
      <ul className="grid gap-0.5 max-lg:grid-cols-2 max-lg:rounded-lg max-lg:bg-card max-lg:p-2 max-lg:text-card-foreground">
        {sections.map(({ id, title }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              onClick={() => {
                clicked.current = true;
                setCurrent(id);
              }}
              aria-current={current === id ? "location" : undefined}
              className={cn(
                "flex min-h-11 items-center rounded-md px-3 text-sm font-semibold transition-colors pointer-fine:min-h-9 max-lg:px-2",
                current === id ? "lg:bg-card lg:text-card-foreground lg:shadow-soft" : "hover:bg-on-table/8",
              )}
            >
              {title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
