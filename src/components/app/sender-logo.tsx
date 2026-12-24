"use client";

import { useState } from "react";

import type { Category } from "@/lib/rules";
import { initials } from "@/lib/senders";
import { cn } from "@/lib/utils";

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
        "grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg text-sm font-extrabold text-ink",
        className,
      )}
      style={{ background: show ? "#fff" : `var(--${category})` }}
    >
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- already a small icon from this app's own route
        <img
          src={`/api/logo?domain=${encodeURIComponent(domain)}`}
          alt=""
          draggable={false}
          loading="lazy"
          className="size-full object-contain"
          onError={() => setFailed(domain)}
        />
      ) : (
        // Drawn, not text: next to the full name it would only be noise.
        <span data-initials={initials(name)} className="before:content-[attr(data-initials)]" />
      )}
    </span>
  );
}

/** People on shared services such as gmail.com have an address as their key, and no logo. */
export const logoDomain = (key: string, spam: string | null = null) =>
  spam || key.includes("@") ? null : key;
