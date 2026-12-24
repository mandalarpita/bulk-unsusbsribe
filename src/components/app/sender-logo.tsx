"use client";

import { useState } from "react";

import type { Category } from "@/lib/rules";
import { initials } from "@/lib/senders";
import { cn } from "@/lib/utils";

const TINTS: Record<Category, string> = {
  social: "bg-lilac",
  work: "bg-sky",
  shopping: "bg-butter",
  news: "bg-sage",
  finance: "bg-sky",
  travel: "bg-lilac",
  bills: "bg-butter",
  other: "bg-sage",
};

/** The sender's own logo, or their initials. `domain` is null when none should be fetched. */
export function SenderLogo({
  name,
  domain,
  category = "other",
  className,
}: {
  name: string;
  domain: string | null;
  category?: Category;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = domain !== null && failed !== domain;
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl text-sm font-bold text-on-tile",
        show ? "bg-white" : TINTS[category],
        className,
      )}
    >
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- already a small icon from this app's own route
        <img
          src={`/api/logo?domain=${encodeURIComponent(domain)}`}
          alt=""
          loading="lazy"
          className="size-full object-contain"
          onError={() => setFailed(domain)}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}

/** People on shared services such as gmail.com have an address as their key, and no logo. */
export const logoDomain = (key: string, spam: string | null = null) =>
  spam || key.includes("@") ? null : key;
