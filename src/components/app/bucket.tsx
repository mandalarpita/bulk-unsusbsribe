import type { LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";

import type { Landing } from "@/lib/pile";
import type { Subscription } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";
import { Count } from "./counter";
import { MiniStamp } from "./stamp";

/** The last thing dropped in. `id` goes up each time, which plays the animation again. */
export interface Drop {
  id: number;
  item: Subscription;
  from: Landing;
}

const PEEKING = 3;
const PLACES = ["left-[24px] -rotate-12", "left-[46px] rotate-3", "left-[68px] rotate-14"];
/** The middle of the opening, and the size of a falling stamp, in pixels. */
const MOUTH = { x: 68, y: 62 };
const FALLING = 52;

const Stamp = ({ item }: { item: Subscription }) => (
  <MiniStamp name={item.name} senderKey={item.key} spam={item.spam} category={item.category} tiny />
);

/** Hangs by its handle at the top of the pile. Stamps fall in, and the latest ones peek out. */
export function Bucket({
  zone,
  label,
  icon: Icon,
  contents,
  drop,
  onTakeOut,
  className,
}: {
  zone: "keep" | "leave";
  label: string;
  icon: LucideIcon;
  /** Newest last. */
  contents: Subscription[];
  drop: Drop | null;
  onTakeOut: (item: Subscription) => void;
  className?: string;
}) {
  const peeking = contents.slice(-PEEKING);
  return (
    <div
      data-zone={zone}
      className={cn("group pointer-events-none absolute top-0 z-1 h-36 w-34 text-ink", `bucket-${zone}`, className)}
    >
      <div className="size-full origin-top transition-transform duration-200 group-data-over:scale-110">
        <div key={drop?.id ?? 0} className={cn("relative isolate size-full origin-top", drop && "swing")}>
          <svg aria-hidden viewBox="0 0 136 144" className="absolute inset-0 size-full">
            <path d="M18 62C18 -2 118 -2 118 62" fill="none" stroke="var(--bucket-dark)" strokeWidth="3" />
            <ellipse cx="68" cy="62" rx="54" ry="11" fill="var(--bucket-dark)" />
          </svg>
          {peeking.map((item, i) => (
            <button
              key={item.key}
              type="button"
              title={`Take out ${item.name}`}
              aria-label={`Take ${item.name} out of ${label}`}
              onClick={() => onTakeOut(item)}
              className={cn(
                "pointer-events-auto absolute top-[27px] size-11 transition-transform hover:-translate-y-2",
                PLACES[i + PEEKING - peeking.length],
              )}
            >
              <span className={cn("block size-full", drop?.item.key === item.key && "pop-up")}>
                <Stamp item={item} />
              </span>
            </button>
          ))}
          {drop && (
            <span
              aria-hidden
              className="falling absolute"
              style={
                {
                  width: FALLING,
                  height: FALLING,
                  left: MOUTH.x - FALLING / 2,
                  top: MOUTH.y - FALLING / 2,
                  "--dx": `${drop.from.x - MOUTH.x}px`,
                  "--dy": `${drop.from.y - MOUTH.y}px`,
                  "--turn": `${drop.from.angle}rad`,
                  "--size": drop.from.width / FALLING,
                } as CSSProperties
              }
            >
              <Stamp item={drop.item} />
            </span>
          )}
          <svg aria-hidden viewBox="0 0 136 144" className="absolute inset-0 z-1 size-full">
            <path
              d="M14 62A54 11 0 0 0 122 62L111 131Q110 138 101 140Q68 145 35 140Q26 138 25 131Z"
              fill="var(--bucket)"
            />
            <path d="M14 62Q18 67 28 69L37 140Q26 138 25 131Z" fill="#fff" opacity="0.22" />
            <path d="M122 62Q118 67 108 69L99 140Q110 138 111 131Z" fill="#000" opacity="0.06" />
            <path d="M14 62A54 11 0 0 0 122 62" fill="none" stroke="var(--bucket-dark)" strokeWidth="4" strokeLinecap="round" />
            <circle cx="18" cy="64" r="4" fill="var(--bucket-dark)" />
            <circle cx="118" cy="64" r="4" fill="var(--bucket-dark)" />
          </svg>
          <span className="absolute inset-x-0 top-[92px] z-1 flex items-center justify-center gap-1.5 font-semibold">
            <Icon aria-hidden className="size-4" /> {label}
            {contents.length > 0 && <Count value={contents.length} className="font-medium" />}
          </span>
        </div>
      </div>
    </div>
  );
}
