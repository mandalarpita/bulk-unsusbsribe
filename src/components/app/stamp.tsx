import { Heart } from "lucide-react";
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
      className={cn("pointer-events-none", tone === "leave" ? "text-post" : "text-keep", className)}
      style={style}
    >
      <g fill="none" stroke="currentColor" transform="rotate(-9 60 55)">
        <circle cx="60" cy="55" r="48" strokeWidth="4" />
        <circle cx="60" cy="55" r="32" strokeWidth="2" />
        {[30, 43, 56, 69, 82].map((y) => (
          <path key={y} d={`M${y === 56 ? 109 : 106} ${y}q9 -8 18 0t18 0t18 0`} strokeWidth="3.5" />
        ))}
        <path id={id} d="M22 55a38 38 0 0 1 76 0" stroke="none" />
        <path id={`${id}b`} d="M18 55a42 42 0 0 0 84 0" stroke="none" />
        <g fill="currentColor" stroke="none" fontWeight="800" textAnchor="middle">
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
        <rect x="4" y="43" width="112" height="24" fill="var(--paper)" stroke="currentColor" strokeWidth="3" />
        <text
          x="60"
          y="61.5"
          fill="currentColor"
          fontSize="18"
          fontWeight="900"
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
  kept = false,
}: {
  name: string;
  senderKey: string;
  spam?: string | null;
  category: Category;
  count?: number;
  kept?: boolean;
}) {
  return (
    <span className="stamp @container block size-full [--tooth:7px]">
      <span className={cn("absolute inset-[7px] grid place-items-center overflow-hidden", artOf(category))}>
        <SenderLogo
          name={name}
          domain={logoDomain(senderKey, spam)}
          category={category}
          className={cn(
            "size-[44cqw] rounded-[8cqw] text-[17cqw] shadow-[0_0_0_2cqw_#fff]",
            count !== undefined && "-translate-y-[8cqw]",
          )}
        />
        {count !== undefined && (
          <span className="display absolute inset-x-0 bottom-[3cqw] text-center text-[25cqw] tabular-nums">
            {number(count)}
          </span>
        )}
        {kept && (
          <span className="absolute top-[4cqw] right-[4cqw] grid size-[24cqw] place-items-center rounded-full bg-keep text-white">
            <Heart aria-hidden className="size-[14cqw] fill-current" />
          </span>
        )}
      </span>
    </span>
  );
}
