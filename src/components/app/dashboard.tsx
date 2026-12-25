"use client";

import { ArrowRight, Heart, Layers, LayoutGrid, MailMinus, Search, Shapes, SlidersHorizontal, X } from "lucide-react";
import { Popover } from "@base-ui/react/popover";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { mosaic, sizeOf } from "@/lib/mosaic";
import { NO_PICKS, selectionOf, setKept, setSelected } from "@/lib/picks";
import { CATEGORY_LABELS, type Category } from "@/lib/rules";
import { play } from "@/lib/sound";
import {
  BUSY_PER_MONTH,
  isFullyLeft,
  isSafeToBulkSelect,
  isWorthKeeping,
  leavable,
  SORT_LABELS,
  sortSubscriptions,
  type Level,
  type SortKey,
  type Subscription,
} from "@/lib/subscriptions";
import { METHOD_LABELS, type UnsubscribeMethod } from "@/lib/unsubscribe";
import { cn } from "@/lib/utils";
import { Bucket, type Drop } from "./bucket";
import { Counter } from "./counter";
import { Heading } from "./heading";
import { usePicks } from "./pick-provider";
import { Pile } from "./pile";
import { ScanProblemAlert } from "./scan-problem";
import { ScrollArea } from "./scroll-area";
import { MailboxStrip } from "./scan-progress";
import { Checkbox, SenderCard } from "./sender-card";
import { SenderPanel } from "./sender-panel";
import { MiniStamp } from "./stamp";
import { LEVEL_LABELS, number, plural } from "./subscription-details";

const PAGE = 60;
/** More than this and the pieces get too small to read. */
const PILE = 50;

const GROUPS = {
  all: { label: "All senders", has: () => true },
  leave: { label: "Suggested to leave", has: (item: Subscription) => item.leaveReason !== null },
  busy: { label: "High volume", has: (item: Subscription) => item.perMonth >= BUSY_PER_MONTH },
  keep: { label: "Worth keeping", has: isWorthKeeping },
  spam: { label: "Possible spam", has: (item: Subscription) => item.spam !== null },
} as const;
type Group = keyof typeof GROUPS;

interface Filters {
  category: Category | "any";
  level: Level | "any";
  method: UnsubscribeMethod["kind"] | "any";
}
const NO_FILTERS: Filters = { category: "any", level: "any", method: "any" };

type Layout = "sheet" | "pile";

/** How the list is set up. Kept while other screens are open. */
export interface ListSetup {
  group: Group;
  search: string;
  filters: Filters;
  sort: SortKey;
  limit: number;
  layout: Layout;
}
export const LIST_SETUP: ListSetup = {
  group: "all",
  search: "",
  filters: NO_FILTERS,
  sort: "most-emails",
  limit: PAGE,
  layout: "sheet",
};

const emailsIn = (items: Subscription[]) => items.reduce((sum, item) => sum + item.emails.length, 0);

function Select<T extends string>({
  label,
  value,
  options,
  any,
  className,
  onChange,
}: {
  label: string;
  value: T;
  options: Record<string, string>;
  any?: string;
  className?: string;
  onChange: (value: T) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
      className={cn("h-11 min-w-0 truncate rounded-md border-r-10 border-transparent pl-2 text-sm font-semibold pointer-fine:h-9", className)}
    >
      {any && <option value="any">{any}</option>}
      {Object.entries(options).map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  );
}

function FilterMenu({ filters, onChange }: { filters: Filters; onChange: (filters: Filters) => void }) {
  const used = Object.values(filters).filter((value) => value !== "any").length;
  const select = "w-full bg-muted";
  return (
    <Popover.Root>
      <Popover.Trigger className={buttonVariants({ variant: "paper" })}>
        <SlidersHorizontal aria-hidden /> Filters{used > 0 && ` (${used})`}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="end" sideOffset={8} className="z-40">
          <Popover.Popup
            aria-label="Filters"
            className="grid w-72 gap-2 rounded-lg bg-popover p-3 text-popover-foreground shadow-float outline-none"
          >
            <Select
              label="Category"
              any="All categories"
              className={select}
              value={filters.category}
              options={CATEGORY_LABELS}
              onChange={(category) => onChange({ ...filters, category })}
            />
            <Select
              label="Interaction"
              any="Any interaction"
              className={select}
              value={filters.level}
              options={LEVEL_LABELS}
              onChange={(level) => onChange({ ...filters, level })}
            />
            <Select
              label="How to unsubscribe"
              any="Any method"
              className={select}
              value={filters.method}
              options={METHOD_LABELS}
              onChange={(method) => onChange({ ...filters, method })}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

interface Held {
  hold: boolean;
  setup: string;
  /** Each sender's emails when it joined the list, in the order they joined. */
  counts: Map<string, number>;
  fewest: number;
}

const holdNow = (sorted: Subscription[], hold: boolean, setup: string): Held => ({
  hold,
  setup,
  counts: new Map(sorted.map((item) => [item.key, item.emails.length])),
  fewest: sorted.reduce((least, item) => Math.min(least, item.emails.length), Infinity),
});

/**
 * While a scan runs, new senders join at the end and the others keep their place
 * and size, so a card never moves under the pointer. Sorted again when the scan ends.
 */
function useSteadyList(sorted: Subscription[], hold: boolean, setup: string) {
  const [held, setHeld] = useState(() => holdNow(sorted, hold, setup));
  const same = held.hold === hold && held.setup === setup;
  const added = hold && same ? sorted.filter((item) => !held.counts.has(item.key)) : [];
  if (!same) setHeld(holdNow(sorted, hold, setup));
  else if (added.length > 0) {
    setHeld({ ...held, counts: new Map([...held.counts, ...holdNow(added, hold, setup).counts]) });
  }
  return useMemo(() => {
    const { counts, fewest } = hold && same ? held : holdNow(sorted, hold, setup);
    const places = new Map([...counts.keys()].map((key, i) => [key, i]));
    const found = [...sorted].sort((a, b) => (places.get(a.key) ?? Infinity) - (places.get(b.key) ?? Infinity) || 0);
    // A list that starts empty has no fewest yet.
    const least = Number.isFinite(fewest) ? fewest : 1;
    return { found, sizes: found.map((item) => sizeOf(counts.get(item.key) ?? item.emails.length, least)) };
  }, [sorted, hold, same, setup, held]);
}

/** The stamps, sized by how much each sender writes. */
function Sheet({
  items,
  sizes,
  openKey,
  onOpen,
}: {
  items: Subscription[];
  sizes: number[];
  openKey: string | null;
  onOpen: (key: string) => void;
}) {
  const { picks, update } = usePicks();
  const list = useRef<HTMLUListElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setWidth(list.current!.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list.current!);
    return () => observer.disconnect();
  }, []);
  const { boxes, height } = useMemo(() => mosaic(sizes, width || 1200), [sizes, width]);

  return (
    <ul ref={list} className="relative mt-4 panes:mt-1" style={{ height }}>
      {items.map((item, i) => (
        <SenderCard
          key={item.key}
          item={item}
          picks={picks}
          update={update}
          open={openKey === item.key}
          onOpen={onOpen}
          order={i}
          {...boxes[i]}
        />
      ))}
    </ul>
  );
}

export function Dashboard({
  subscriptions,
  scanning,
  setup,
  onSetup,
}: {
  subscriptions: Subscription[];
  scanning: boolean;
  setup: ListSetup;
  onSetup: (change: Partial<ListSetup>) => void;
}) {
  const { picks, update } = usePicks();
  const { group, search, filters, sort, limit, layout } = setup;
  const [openKey, setOpenKey] = useState<string | null>(null);

  const active = useMemo(() => subscriptions.filter((item) => !isFullyLeft(item)), [subscriptions]);
  const tabs = useMemo(
    () =>
      (Object.keys(GROUPS) as Group[])
        .map((key) => ({ key, count: active.filter(GROUPS[key].has).length }))
        .filter(({ key, count }) => key !== "spam" || count > 0),
    [active],
  );
  const sorted = useMemo(() => {
    const text = search.trim().toLowerCase();
    return sortSubscriptions(
      active.filter(
        (item) =>
          GROUPS[group].has(item) &&
          (filters.category === "any" || item.category === filters.category) &&
          (filters.level === "any" || item.level === filters.level) &&
          (filters.method === "any" || item.lists.some((list) => list.method.kind === filters.method)) &&
          `${item.name} ${item.lists.map((list) => `${list.address} ${list.title ?? ""}`).join(" ")}`
            .toLowerCase()
            .includes(text),
      ),
      sort,
    );
  }, [active, group, filters, search, sort]);
  const { found, sizes } = useSteadyList(sorted, scanning, JSON.stringify([group, filters, search, sort]));

  // Elsewhere these are left out, so nobody picks their bank by accident. In
  // their own tab, "Select all" can only mean them.
  const mayPick = group === "keep" ? (item: Subscription) => leavable(item).length > 0 : isSafeToBulkSelect;
  const pickable = found.filter((item) => mayPick(item) && !picks.kept.has(item.key));
  const leftOut = found.filter((item) => !pickable.includes(item));
  const keeping = leftOut.filter((item) => picks.kept.has(item.key)).length;
  const noLink = leftOut.filter((item) => !picks.kept.has(item.key) && leavable(item).length === 0).length;
  const unsafe = leftOut.length - keeping - noLink;
  const why = [
    unsafe > 0 && `${number(unsafe)} left out to be safe`,
    noLink > 0 && `${number(noLink)} with no unsubscribe link`,
    keeping > 0 && `${number(keeping)} you’re keeping`,
  ].filter(Boolean);
  const pickedHere = pickable.filter((item) => selectionOf(picks, item) === "all").length;
  const allPicked = pickable.length > 0 && pickedHere === pickable.length;

  const panelItem = found.find((item) => item.key === openKey);
  const open = useCallback((key: string) => setOpenKey((now) => (now === key ? null : key)), []);
  const close = () => {
    // Back to where the reader was.
    document.querySelector<HTMLElement>(`[data-details="${CSS.escape(openKey ?? "")}"]`)?.focus();
    setOpenKey(null);
  };
  const narrowed = search.trim() !== "" || group !== "all" || Object.values(filters).some((v) => v !== "any");
  const emails = emailsIn(active);
  const shown = found.slice(0, limit);
  const shownSizes = useMemo(() => sizes.slice(0, limit), [sizes, limit]);

  return (
    <>
      <Heading actions={<MailboxStrip />}>
        <Counter value={active.length} /> {active.length === 1 ? "sender" : "senders"}, <Counter value={emails} />{" "}
        {emails === 1 ? "email" : "emails"}
      </Heading>
      <ScanProblemAlert className="mb-4" />

      <div className="flex flex-wrap items-center gap-2">
        {/* The first name lines up with the page, so its button sticks out. */}
        <div role="group" aria-label="Show" className="-mx-4 flex max-w-[calc(100%+2rem)] gap-1 overflow-x-auto px-1 py-1">
          {tabs.map(({ key, count }) => (
            <button
              key={key}
              type="button"
              aria-pressed={group === key}
              onClick={() => onSetup({ group: key, limit: PAGE })}
              className={cn(
                "flex h-11 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-semibold transition-colors pointer-fine:h-9",
                group === key ? "bg-card text-card-foreground shadow-soft" : "hover:bg-on-table/8",
              )}
            >
              {GROUPS[key].label} <span className="font-medium tabular-nums opacity-75">{number(count)}</span>
            </button>
          ))}
        </div>
        <label className="ml-auto flex h-11 min-w-0 flex-1 basis-40 items-center gap-2 rounded-md bg-card px-3 pointer-fine:h-9 sm:max-w-64 text-card-foreground outline-offset-2 focus-within:outline-3 focus-within:outline-ring">
          <Search aria-hidden className="size-4 shrink-0" />
          <input
            type="search"
            aria-label="Search senders"
            placeholder="Search"
            autoComplete="off"
            spellCheck={false}
            value={search}
            onChange={(event) => onSetup({ search: event.target.value })}
            className="w-full min-w-0 bg-transparent text-base outline-none! pointer-fine:text-sm placeholder:text-muted-foreground"
          />
        </label>
        <FilterMenu filters={filters} onChange={(filters) => onSetup({ filters })} />
        <Select
          label="Sort by"
          className="bg-card text-card-foreground max-sm:w-full"
          value={sort}
          options={SORT_LABELS}
          onChange={(sort) => onSetup({ sort })}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <label
          className={cn("mr-auto flex min-h-11 items-center gap-2.5 text-sm font-semibold pointer-fine:min-h-9", pickable.length > 0 && "cursor-pointer")}
        >
          <Checkbox
            checked={allPicked}
            partly={pickedHere > 0 && !allPicked}
            disabled={pickable.length === 0}
            onChange={() => {
              play(allPicked ? "lift" : "stamp");
              update((p) => setSelected(p, pickable, !allPicked));
            }}
          />
          <span>
            Select all {number(pickable.length)}
            {why.length > 0 && <span className="font-medium"> · {why.join(" · ")}</span>}
          </span>
        </label>
        <LayoutSwitch layout={layout} onLayout={(layout) => onSetup({ layout })} />
      </div>
      <p role="status" className="sr-only">
        {plural(found.length, "sender")} shown
      </p>

      <ScrollArea name="list" className="panes:mt-0" resetOn={JSON.stringify([group, filters, search, sort, layout])}>
        {found.length === 0 ? (
          <div className="my-auto py-14 text-center">
            <p className="display text-2xl">{narrowed ? "Nothing matches" : "No subscriptions found yet"}</p>
            {narrowed && (
              <Button
                variant="paper"
                className="mt-5"
                onClick={() => onSetup({ group: "all", search: "", filters: NO_FILTERS, limit: PAGE })}
              >
                <X aria-hidden /> Clear filters
              </Button>
            )}
          </div>
        ) : layout === "pile" ? (
          <PileView items={found} openKey={openKey} onOpen={open} />
        ) : (
          <>
            <Sheet items={shown} sizes={shownSizes} openKey={openKey} onOpen={open} />
            {found.length > limit && (
              <Button variant="line" className="mt-4 w-full" onClick={() => onSetup({ limit: limit + PAGE })}>
                Show {number(Math.min(PAGE, found.length - limit))} more
              </Button>
            )}
          </>
        )}

        <Tray items={active} narrow={panelItem !== undefined} />
      </ScrollArea>
      {panelItem && <SenderPanel item={panelItem} onClose={close} />}
    </>
  );
}

function LayoutSwitch({ layout, onLayout }: { layout: Layout; onLayout: (layout: Layout) => void }) {
  const { setView } = usePicks();
  const options = [
    { key: "sheet", label: "Stamps", icon: LayoutGrid },
    { key: "pile", label: "Pile", icon: Shapes },
  ] as const;
  return (
    <div role="group" aria-label="Layout" className="flex gap-0.5 rounded-md bg-well p-1 max-sm:w-full">
      {options.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={layout === key}
          onClick={() => onLayout(key)}
          className={cn(
            "flex h-10 items-center justify-center gap-1.5 rounded-sm px-3 text-sm font-semibold whitespace-nowrap pointer-fine:h-8 max-sm:flex-1 max-sm:px-2 transition-colors",
            layout === key ? "bg-card text-card-foreground shadow-soft" : "hover:bg-on-table/8",
          )}
        >
          <Icon aria-hidden className="size-4 max-sm:hidden" /> {label}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setView("one-at-a-time")}
        className="flex h-10 items-center justify-center gap-1.5 rounded-sm px-3 text-sm font-semibold whitespace-nowrap pointer-fine:h-8 max-sm:flex-1 max-sm:px-2 transition-colors hover:bg-on-table/8"
      >
        <Layers aria-hidden className="size-4 max-sm:hidden" /> One at a time
      </button>
    </div>
  );
}

/** Every sender in one heap, sized by how much they send. Throw them where they belong. */
function PileView({
  items,
  openKey,
  onOpen,
}: {
  items: Subscription[];
  openKey: string | null;
  onOpen: (key: string) => void;
}) {
  const { picks, update } = usePicks();
  const [drops, setDrops] = useState<Partial<Record<"keep" | "leave", Drop>>>({});
  const saved = drops.leave && drops.leave.item.perMonth >= 1 ? drops.leave : null;
  const { pieces, keeping, leaving } = useMemo(() => {
    const pieces = sortSubscriptions(items, "most-emails")
      .filter((item) => selectionOf(picks, item) === "none" && !picks.kept.has(item.key))
      .slice(0, PILE)
      .map((item) => ({
        key: item.key,
        weight: item.emails.length,
        label: `${item.name}, ${plural(item.emails.length, "email")}`,
        item,
      }));
    // In the order they were picked, so the latest is on top.
    const byKey = new Map(items.map((item) => [item.key, item]));
    const byList = new Map(items.flatMap((item) => item.lists.map((list) => [list.id, item])));
    const present = (item: Subscription | undefined) => item !== undefined;
    const leaving = new Set([...picks.selected].reverse().map((id) => byList.get(id)).filter(present));
    return {
      pieces,
      keeping: [...picks.kept].map((key) => byKey.get(key)).filter(present),
      leaving: [...leaving].filter((item) => selectionOf(picks, item) !== "none").reverse(),
    };
  }, [items, picks]);

  return (
    <Pile
      items={pieces}
      fill={0.27}
      min={32}
      max={132}
      className="mt-4 panes:mt-1 min-h-[27rem] flex-1 sm:min-h-[26rem] panes:min-h-72 rounded-lg bg-well"
      render={({ item }) => (
        <span className={cn("block size-full", openKey === item.key && "brightness-110")}>
          <MiniStamp
            name={item.name}
            senderKey={item.key}
            spam={item.spam}
            category={item.category}
            count={item.emails.length}
          />
        </span>
      )}
      onOpen={onOpen}
      onZone={(key, zone, from) => {
        const item = items.find((one) => one.key === key);
        if (!item || (zone === "leave" && leavable(item).length === 0)) return;
        const bucket = zone === "keep" ? "keep" : "leave";
        setDrops((all) => ({ ...all, [bucket]: { id: (all[bucket]?.id ?? 0) + 1, item, from } }));
        play(bucket === "keep" ? "keep" : "post");
        update((p) => (bucket === "keep" ? setKept(p, item, true) : setSelected(p, [item], true)));
      }}
    >
      <Bucket
        zone="keep"
        label="Keep"
        icon={Heart}
        contents={keeping}
        drop={drops.keep ?? null}
        onTakeOut={(item) => {
          play("lift");
          update((p) => setKept(p, item, false));
        }}
        className="left-3 sm:left-8"
      />
      <Bucket
        zone="leave"
        label="Leave"
        icon={MailMinus}
        contents={leaving}
        drop={drops.leave ?? null}
        onTakeOut={(item) => {
          play("lift");
          update((p) => setSelected(p, [item], false));
        }}
        className="right-3 sm:right-8"
      />
      {saved && (
        <span
          key={saved.id}
          aria-hidden
          className="float-up display absolute top-37 right-3 z-1 w-34 text-center text-xl sm:right-8"
        >
          {`\u2212${number(Math.round(saved.item.perMonth))} a month`}
        </span>
      )}
      {/* Between the buckets, clear of the pile. */}
      <p className="pointer-events-none absolute inset-x-48 top-5 text-center text-sm font-semibold text-balance max-sm:inset-x-3 max-sm:top-38">
        {pieces.length === 0 ? "All sorted" : !drops.keep && !drops.leave && "Drop each one in a bucket"}
        {pieces.length === PILE && <span className="block font-medium">Showing the {PILE} biggest</span>}
      </p>
    </Pile>
  );
}

const SHOWN = 9;

/** What's been picked so far, and what it saves. */
function Tray({ items, narrow }: { items: Subscription[]; narrow: boolean }) {
  const { picks, update, setView } = usePicks();
  const chosen = items.filter((item) => selectionOf(picks, item) !== "none");
  const total = items.reduce((sum, item) => sum + item.perMonth, 0);
  const fewer = chosen.reduce(
    (sum, item) =>
      sum + item.lists.filter((list) => picks.selected.has(list.id)).reduce((n, list) => n + list.perMonth, 0),
    0,
  );
  const share = total > 0 ? fewer / total : 0;

  return (
    <div className={cn("pointer-events-none sticky bottom-3 z-20 mt-auto flex min-h-17 items-end justify-center pt-5 transition-[margin] duration-200", narrow && "lg:mr-92")}>
      <div
        className={cn(
          "pointer-events-auto relative flex items-center gap-3 overflow-hidden rounded-lg bg-card py-1.5 pr-1.5 pl-4 text-card-foreground shadow-float max-sm:w-full",
          chosen.length === 0 && "sr-only",
        )}
      >
        {chosen.length > 0 && (
          <div role="group" aria-label="Selected senders" className="flex shrink-0 pr-2 max-md:hidden">
            {chosen.slice(-SHOWN).map((item) => (
              <button
                key={item.key}
                type="button"
                title={`Put back ${item.name}`}
                aria-label={`Put back ${item.name}`}
                onClick={() => {
                  play("lift");
                  update((p) => setSelected(p, [item], false));
                }}
                className="drop-in -mr-3 size-9 transition-transform hover:z-1 hover:-translate-y-1"
              >
                <MiniStamp name={item.name} senderKey={item.key} spam={item.spam} category={item.category} tiny />
              </button>
            ))}
          </div>
        )}
        <p role="status" className="min-w-0 flex-1 tabular-nums">
          <span className={cn("block font-bold", chosen.length > 0 && "text-sm")}>
            {chosen.length === 0 ? "Nothing selected" : `${number(chosen.length)} selected`}
          </span>
          {fewer >= 1 && (
            <span className="block truncate text-xs max-sm:hidden">
              About {number(Math.round(fewer))} fewer emails a month, {Math.round(share * 100)}% of this mail
            </span>
          )}
        </p>
        {chosen.length > 0 && (
          <Button
            variant="ghost"
            onClick={() => {
              play("lift");
              update((p) => ({ ...p, selected: NO_PICKS.selected }));
            }}
          >
            <X aria-hidden /> <span className="max-sm:sr-only">Clear</span>
          </Button>
        )}
        {chosen.length > 0 && (
          <Button onClick={() => setView("review")}>
            Review <ArrowRight aria-hidden />
          </Button>
        )}
        {/* How much quieter the mailbox gets. */}
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary transition-transform duration-500"
          style={{ transform: `scaleX(${share})` }}
        />
      </div>
    </div>
  );
}
