"use client";

import { ArrowRight, Heart, Layers, LayoutGrid, MailMinus, Search, Shapes, SlidersHorizontal, X } from "lucide-react";
import { Popover } from "@base-ui/react/popover";
import { useCallback, useMemo, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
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
import { Heading } from "./heading";
import { usePicks } from "./pick-provider";
import { Pile } from "./pile";
import { ScanProblemAlert } from "./scan-problem";
import { MailboxStrip } from "./scan-progress";
import { Checkbox, SenderCard } from "./sender-card";
import { SenderPanel } from "./sender-panel";
import { MiniStamp } from "./stamp";
import { LEVEL_LABELS, number, plural } from "./subscription-details";

const PAGE = 60;
/** More than this and the pieces get too small to read. */
const PILE = 50;
const BIG = 3;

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
      className={cn("h-11 min-w-0 truncate rounded-md border-r-10 border-transparent pl-3 font-semibold", className)}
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
            className="grid w-72 gap-2 rounded-lg bg-popover p-3 text-popover-foreground shadow-xl outline-none"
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

export function Dashboard({
  subscriptions,
  fresh,
  onShowFresh,
  setup,
  onSetup,
}: {
  subscriptions: Subscription[];
  fresh: number;
  onShowFresh: () => void;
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
  const found = useMemo(() => {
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

  const pickable = found.filter((item) => isSafeToBulkSelect(item) && !picks.kept.has(item.key));
  const skipped = found.length - pickable.length;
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
  // The biggest senders get the biggest stamps, but only while they come first.
  const bigOnes = sort === "most-emails" && found.length > BIG * 2 ? BIG : 0;

  return (
    <>
      <Heading actions={<MailboxStrip fresh={fresh} onShowFresh={onShowFresh} />}>
        {plural(active.length, "sender")}, {plural(emailsIn(active), "email")}
      </Heading>
      <ScanProblemAlert className="mb-4" />

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Show" className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 py-1">
          {tabs.map(({ key, count }) => (
            <button
              key={key}
              type="button"
              aria-pressed={group === key}
              onClick={() => onSetup({ group: key, limit: PAGE })}
              className={cn(
                "flex h-11 shrink-0 items-center gap-2 rounded-md px-3 font-semibold transition-colors",
                group === key ? "bg-white text-[#14204a]" : "bg-well text-white hover:bg-white/15",
              )}
            >
              {GROUPS[key].label} <span className="display text-xl tabular-nums">{number(count)}</span>
            </button>
          ))}
        </div>
        <label className="flex h-11 min-w-0 flex-1 basis-44 items-center gap-2 rounded-md bg-card px-3 text-card-foreground outline-offset-2 focus-within:outline-3 focus-within:outline-ring">
          <Search aria-hidden className="size-4 shrink-0" />
          <input
            type="search"
            aria-label="Search senders"
            placeholder="Search"
            autoComplete="off"
            spellCheck={false}
            value={search}
            onChange={(event) => onSetup({ search: event.target.value })}
            className="w-full min-w-0 bg-transparent text-base outline-none! placeholder:text-muted-foreground"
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

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <label
          className={cn("mr-auto flex min-h-11 items-center gap-2.5 font-semibold", pickable.length > 0 && "cursor-pointer")}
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
          Select all {number(pickable.length)}
          {skipped > 0 && <span className="font-medium">· {number(skipped)} left out to be safe</span>}
        </label>
        <LayoutSwitch layout={layout} onLayout={(layout) => onSetup({ layout })} />
      </div>
      <p role="status" className="sr-only">
        {plural(found.length, "sender")} shown
      </p>

      {found.length === 0 ? (
        <div className="my-auto py-14 text-center">
          <p className="display text-4xl">{narrowed ? "Nothing matches" : "No subscriptions found yet"}</p>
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
          <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,11.5rem),1fr))] gap-3 max-sm:grid-cols-[repeat(auto-fill,minmax(min(100%,9.2rem),1fr))]">
            {found.slice(0, limit).map((item, i) => (
              <SenderCard
                key={item.key}
                item={item}
                picks={picks}
                update={update}
                open={openKey === item.key}
                onOpen={open}
                big={i < bigOnes}
                order={i}
              />
            ))}
          </ul>
          {found.length > limit && (
            <Button variant="line" className="mt-4 w-full" onClick={() => onSetup({ limit: limit + PAGE })}>
              Show {number(Math.min(PAGE, found.length - limit))} more
            </Button>
          )}
        </>
      )}

      {panelItem && <SenderPanel item={panelItem} onClose={close} />}
      <Tray items={active} narrow={panelItem !== undefined} />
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
    <div role="group" aria-label="Layout" className="flex gap-1 rounded-md bg-well p-1 max-sm:w-full">
      {options.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={layout === key}
          onClick={() => onLayout(key)}
          className={cn(
            "flex h-10 items-center justify-center gap-2 rounded-sm px-3 whitespace-nowrap max-sm:flex-1 max-sm:px-2 max-sm:text-sm font-semibold transition-colors",
            layout === key ? "bg-white text-[#14204a]" : "hover:bg-white/15",
          )}
        >
          <Icon aria-hidden className="size-4.5 max-sm:hidden" /> {label}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setView("one-at-a-time")}
        className="flex h-10 items-center justify-center gap-2 rounded-sm px-3 whitespace-nowrap max-sm:flex-1 max-sm:px-2 max-sm:text-sm font-semibold transition-colors hover:bg-white/15"
      >
        <Layers aria-hidden className="size-4.5 max-sm:hidden" /> One at a time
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
  const [saved, setSaved] = useState<{ id: number; text: string } | null>(null);
  const pieces = useMemo(
    () =>
      sortSubscriptions(items, "most-emails")
        .filter((item) => selectionOf(picks, item) === "none")
        .slice(0, PILE)
        .map((item) => ({
          key: item.key,
          weight: item.emails.length,
          label: `${item.name}, ${plural(item.emails.length, "email")}`,
          item,
          kept: picks.kept.has(item.key),
        })),
    [items, picks],
  );
  const zone =
    "absolute top-3 z-1 flex h-28 w-[min(44%,15rem)] flex-col items-center justify-center gap-2 rounded-t-3xl rounded-b-md text-lg font-bold text-white transition-transform data-over:scale-108";

  return (
    <Pile
      items={pieces}
      fill={0.42}
      min={36}
      max={210}
      className="mt-3 min-h-[34rem] sm:min-h-[26rem] flex-1 rounded-lg bg-well"
      render={({ item, kept }) => (
        <span className={cn("block size-full", openKey === item.key && "brightness-110")}>
          <MiniStamp
            name={item.name}
            senderKey={item.key}
            spam={item.spam}
            category={item.category}
            count={item.emails.length}
            kept={kept}
          />
        </span>
      )}
      onOpen={onOpen}
      onZone={(key, zone) => {
        const item = items.find((one) => one.key === key);
        if (!item) return;
        if (zone === "keep") {
          play("keep");
          return update((p) => setKept(p, item, true));
        }
        if (leavable(item).length === 0) return;
        play("post");
        setSaved((last) => ({
          id: (last?.id ?? 0) + 1,
          text: item.perMonth >= 1 ? `\u2212${number(Math.round(item.perMonth))} a month` : "Posted",
        }));
        update((p) => setSelected(p, [item], true));
      }}
    >
      <div data-zone="keep" className={cn(zone, "left-3 bg-keep")}>
        <span aria-hidden className="h-2.5 w-3/5 rounded-full bg-[#04291c]" />
        <span className="flex items-center gap-2">
          <Heart aria-hidden className="size-5" /> Keep
        </span>
      </div>
      <div data-zone="leave" className={cn(zone, "right-3 bg-post")}>
        <span aria-hidden className="h-2.5 w-3/5 rounded-full bg-[#4a0d05]" />
        <span className="flex items-center gap-2">
          <MailMinus aria-hidden className="size-5" /> Leave
        </span>
      </div>
      {saved && (
        <span
          key={saved.id}
          aria-hidden
          className="float-up display absolute top-32 right-3 z-1 w-[min(44%,15rem)] text-center text-3xl"
        >
          {saved.text}
        </span>
      )}
      <p className="pointer-events-none absolute inset-x-0 top-33 px-4 text-center font-semibold text-balance">
        {pieces.length === 0 ? "All sorted" : "Drag or throw them in. Click one for details."}
        {items.length > PILE && <span className="block font-medium">Showing the {PILE} biggest</span>}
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
    <div className={cn("sticky bottom-3 z-20 mt-auto pt-5 transition-[margin] duration-200", narrow && "lg:mr-100")}>
      <div
        className={cn(
          "relative flex items-center gap-3 overflow-hidden rounded-lg py-2.5 pr-2.5 pl-4 text-white shadow-[0_6px_20px_rgb(6_14_48/0.45)] transition-colors duration-300",
          chosen.length > 0 ? "bg-post" : "bg-[#14204a]",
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
                className="drop-in -mr-3 size-12 transition-transform hover:z-1 hover:-translate-y-1"
              >
                <MiniStamp name={item.name} senderKey={item.key} spam={item.spam} category={item.category} />
              </button>
            ))}
          </div>
        )}
        <p role="status" className="min-w-0 flex-1 tabular-nums">
          <span className={cn("block font-bold", chosen.length > 0 && "display text-2xl")}>
            {chosen.length === 0 ? "Nothing selected" : `${number(chosen.length)} selected`}
          </span>
          {fewer >= 1 && (
            <span className="block truncate text-sm font-semibold max-sm:hidden">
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
        <Button disabled={chosen.length === 0} focusableWhenDisabled onClick={() => setView("review")}>
          Review <ArrowRight aria-hidden />
        </Button>
        {/* How much quieter the mailbox gets. */}
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-1 origin-left bg-sun transition-transform duration-500"
          style={{ transform: `scaleX(${share})` }}
        />
      </div>
    </div>
  );
}
