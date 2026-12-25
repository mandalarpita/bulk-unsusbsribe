import { useId } from "react";

import type { Category } from "@/lib/rules";
import { cn } from "@/lib/utils";
import { logoDomain, SenderLogo } from "./sender-logo";
import { number } from "./subscription-details";

/** The printed picture on a stamp. Each kind of sender has its own colour and pattern. */
export const artOf = (category: Category) => `art art-${category}`;

/** A round postmark. Decorative: the words next to it say the same. */
export function Postmark({
  word,
  tone = "leave",
  className,
  style,
}: {
  word: string;
  tone?: "leave" | "keep";
  className?: string;
  style?: React.CSSProperties;
}) {
  const id = useId();
  return (
    <svg
      aria-hidden
      viewBox="0 0 170 110"
      className={cn("pointer-events-none", tone === "leave" ? "text-post-ink" : "text-keep-ink", className)}
      style={style}
    >
      <g fill="none" stroke="currentColor" transform="rotate(-9 60 55)">
        <circle cx="60" cy="55" r="48" strokeWidth="2.5" />
        <circle cx="60" cy="55" r="32" strokeWidth="1.5" />
        {[30, 43, 56, 69, 82].map((y) => (
          <path key={y} d={`M${y === 56 ? 109 : 106} ${y}q9 -8 18 0t18 0t18 0`} strokeWidth="2.5" />
        ))}
        <path id={id} d="M22 55a38 38 0 0 1 76 0" stroke="none" />
        <path id={`${id}b`} d="M18 55a42 42 0 0 0 84 0" stroke="none" />
        <g fill="currentColor" stroke="none" fontWeight="600" textAnchor="middle">
          <text fontSize="10.5" letterSpacing="0.6">
            <textPath href={`#${id}`} startOffset="50%">
              {tone === "leave" ? "RETURN TO" : "WELCOME IN"}
            </textPath>
          </text>
          <text fontSize="10.5" letterSpacing="0.6" dominantBaseline="alphabetic">
            <textPath href={`#${id}b`} startOffset="50%">
              {tone === "leave" ? "SENDER" : "MY INBOX"}
            </textPath>
          </text>
        </g>
      </g>
      <g transform="rotate(-9 60 55)">
        <rect x="4" y="43" width="112" height="24" fill="var(--paper)" stroke="currentColor" strokeWidth="2" />
        <text
          x="60"
          y="61.5"
          fill="currentColor"
          fontSize="18"
          fontWeight="700"
          textAnchor="middle"
          textLength={word.length > 6 ? 98 : undefined}
          lengthAdjust="spacingAndGlyphs"
        >
          {word}
        </text>
      </g>
    </svg>
  );
}

/** A small square stamp that scales with its box. For piles and rows. */
export function MiniStamp({
  name,
  senderKey,
  spam = null,
  category,
  count,
  tiny = false,
}: {
  name: string;
  senderKey: string;
  spam?: string | null;
  category: Category;
  count?: number;
  /** Finer teeth, for sizes under about 50 pixels. */
  tiny?: boolean;
}) {
  return (
    <span className={cn("stamp @container block size-full", tiny ? "[--tooth:4px]" : "[--tooth:7px]")}>
      <span className={cn("absolute grid place-items-center overflow-hidden", tiny ? "inset-[3px]" : "inset-[7px]", artOf(category))}>
        <SenderLogo
          name={name}
          domain={logoDomain(senderKey, spam)}
          category={category}
          className={cn(
            "size-[44cqw] rounded-[8cqw] text-[17cqw]",
            count !== undefined && "-translate-y-[8cqw]",
          )}
        />
        {count !== undefined && (
          <span className="display absolute inset-x-0 bottom-[3cqw] text-center text-[25cqw] tabular-nums">
            {number(count)}
          </span>
        )}
      </span>
    </span>
  );
}
