"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** Links to the sections of a long page. The one being read is marked. */
export function PageContents({ sections }: { sections: readonly { id: string; title: string }[] }) {
  const [current, setCurrent] = useState(sections[0].id);

  useEffect(() => {
    const mark = () => {
      const page = document.documentElement;
      const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= page.scrollHeight - 2;
      const reached = sections.filter(
        ({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < window.innerHeight / 3,
      );
      setCurrent((atEnd ? sections.at(-1) : (reached.at(-1) ?? sections[0]))!.id);
    };
    mark();
    window.addEventListener("scroll", mark, { passive: true });
    window.addEventListener("resize", mark);
    return () => {
      window.removeEventListener("scroll", mark);
      window.removeEventListener("resize", mark);
    };
  }, [sections]);

  return (
    <nav aria-label="On this page" className="lg:sticky lg:top-22 lg:self-start">
      <ul className="flex flex-wrap gap-1 lg:flex-col">
        {sections.map(({ id, title }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={current === id ? "location" : undefined}
              className={cn(
                "flex min-h-11 items-center rounded-md px-3 font-semibold transition-colors",
                current === id ? "bg-white text-[#14204a]" : "text-white hover:bg-white/15",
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
