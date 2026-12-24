"use client";

import { ArrowRight, Check, Layers, Search, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { NO_PICKS, selectionOf, setSelected } from "@/lib/picks";
import { CATEGORY_LABELS, type Category } from "@/lib/rules";
import {
  BUSY_PER_MONTH,
  isFullyLeft,
  isSafeToBulkSelect,
  isWorthKeeping,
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
import { ScanProblemAlert } from "./scan-problem";
import { MailboxStrip } from "./scan-progress";
import { Checkbox, SenderCard } from "./sender-card";
import { SenderPanel } from "./sender-panel";
import { AccountMenu } from "./site-chrome";
import { LEVEL_LABELS, number, plural } from "./subscription-details";

const PAGE = 60;

const GROUPS = {
  all: { label: "All senders", tile: "bg-sky", has: () => true },
  leave: { label: "Suggested to leave", tile: "bg-butter", has: (item: Subscription) => item.leaveReason !== null },
  busy: { label: "High volume", tile: "bg-lilac", has: (item: Subscription) => item.perMonth >= BUSY_PER_MONTH },
  keep: { label: "Worth keeping", tile: "bg-sage", has: isWorthKeeping },
  spam: { label: "Possible spam", tile: "bg-[#f3cfc6]", has: (item: Subscription) => item.spam !== null },
} as const;
type Group = keyof typeof GROUPS;

interface Filters {
  category: Category | "any";
  level: Level | "any";
  method: UnsubscribeMethod["kind"] | "any";
}
const NO_FILTERS: Filters = { category: "any", level: "any", method: "any" };

const emailsIn = (items: Subscription[]) => items.reduce((sum, item) => sum + item.emails.length, 0);

function Select<T extends string>({
  label,
  value,
  options,
  any,
  onChange,
}: {
  label: string;
  value: T;
  options: Record<string, string>;
  any?: string;
  onChange: (value: T) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
      className="h-11 w-full min-w-0 truncate rounded-full border-r-12 border-transparent bg-card pl-4 outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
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

export function Dashboard({
  subscriptions,
  fresh,
  onShowFresh,
}: {
  subscriptions: Subscription[];
  fresh: number;
  onShowFresh: () => void;
}) {
  const { picks, update, setView } = usePicks();
  const [group, setGroup] = useState<Group>("all");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sort, setSort] = useState<SortKey>("most-emails");
  const [limit, setLimit] = useState(PAGE);
  const [openKey, setOpenKey] = useState<string | null>(null);

  const active = useMemo(() => subscriptions.filter((item) => !isFullyLeft(item)), [subscriptions]);
  const tiles = useMemo(
    () =>
      (Object.keys(GROUPS) as Group[]).map((key) => {
        const items = active.filter(GROUPS[key].has);
        return { key, count: items.length, emails: emailsIn(items) };
      }),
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
  const chosen = active.filter((item) => selectionOf(picks, item) !== "none");
  const fewer = chosen.reduce(
    (sum, item) =>
      sum + item.lists.filter((list) => picks.selected.has(list.id)).reduce((n, list) => n + list.perMonth, 0),
    0,
  );

  const panelItem = found.find((item) => item.key === openKey) ?? found[0];
  const open = useCallback((key: string) => setOpenKey(key), []);
  const show = (key: Group) => {
    setGroup(key);
    setLimit(PAGE);
  };
  const narrowed = search.trim() !== "" || group !== "all" || Object.values(filters).some((v) => v !== "any");

  return (
    <>
      <Heading
        actions={
          <>
            <label className="flex h-11 min-w-0 items-center gap-2 rounded-full bg-card px-4 outline-offset-2 focus-within:outline-2 focus-within:outline-ring max-sm:order-last max-sm:w-full sm:w-72">
              <Search aria-hidden className="size-4 shrink-0" />
              <input
                type="search"
                aria-label="Search senders"
                placeholder="Search"
                autoComplete="off"
                spellCheck={false}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground"
              />
            </label>
            <AccountMenu />
          </>
        }
      >
        Subscriptions
      </Heading>

      <ScanProblemAlert className="mb-4" />
      <div role="group" aria-label="Show" className="grid grid-cols-2 gap-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {tiles
          .filter(({ key, count }) => key !== "spam" || count > 0)
          .map(({ key, count, emails }) => (
            <button
              key={key}
              type="button"
              aria-pressed={group === key}
              onClick={() => show(key)}
              className={cn(
                "relative cursor-pointer rounded-2xl px-4 py-3.5 text-left text-on-tile outline-offset-2 transition-[filter] hover:brightness-97 focus-visible:outline-2 focus-visible:outline-ring",
                GROUPS[key].tile,
              )}
            >
              <span className="block pr-6">{GROUPS[key].label}</span>
              {group === key && (
                <span aria-hidden className="absolute top-3 right-3 grid size-6 place-items-center rounded-full bg-white/75">
                  <Check className="size-3.5" />
                </span>
              )}
              <span className="block text-3xl leading-tight font-semibold tabular-nums">{number(count)}</span>
              <span className="block text-sm tabular-nums">{plural(emails, "email")}</span>
            </button>
          ))}
      </div>
      <div className="mt-4">
        <MailboxStrip fresh={fresh} onShowFresh={onShowFresh} />
      </div>

      <div className="mt-4 flex items-start gap-4">
        <section aria-label="Senders" className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <label className={cn("mr-auto flex min-h-11 items-center gap-2.5 font-semibold", pickable.length > 0 && "cursor-pointer")}>
              <Checkbox
                checked={allPicked}
                partly={pickedHere > 0 && !allPicked}
                disabled={pickable.length === 0}
                onChange={() => update((p) => setSelected(p, pickable, !allPicked))}
              />
              Select all {number(pickable.length)}
              {skipped > 0 && (
                <span className="font-medium text-muted-foreground">· {number(skipped)} left out to be safe</span>
              )}
            </label>
            <Button size="tall" variant="outline" onClick={() => setView("one-at-a-time")}>
              <Layers aria-hidden /> One at a time
            </Button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Select
              label="Category"
              any="All categories"
              value={filters.category}
              options={CATEGORY_LABELS}
              onChange={(category) => setFilters({ ...filters, category })}
            />
            <Select
              label="Interaction"
              any="Any interaction"
              value={filters.level}
              options={LEVEL_LABELS}
              onChange={(level) => setFilters({ ...filters, level })}
            />
            <Select
              label="How to unsubscribe"
              any="Any method"
              value={filters.method}
              options={METHOD_LABELS}
              onChange={(method) => setFilters({ ...filters, method })}
            />
            <Select label="Sort by" value={sort} options={SORT_LABELS} onChange={setSort} />
          </div>
          <p role="status" className="sr-only">
            {plural(found.length, "sender")} shown
          </p>

          {found.length === 0 ? (
            <div className="mt-3 rounded-2xl bg-card p-10 text-center">
              <p className="text-lg font-semibold">{narrowed ? "Nothing matches" : "No subscriptions found yet"}</p>
              {narrowed && (
                <Button
                  size="tall"
                  variant="secondary"
                  className="mt-4"
                  onClick={() => {
                    setSearch("");
                    setFilters(NO_FILTERS);
                    show("all");
                  }}
                >
                  <X aria-hidden /> Clear filters
                </Button>
              )}
            </div>
          ) : (
            <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,15.5rem),1fr))] gap-3">
              {found.slice(0, limit).map((item) => (
                <SenderCard
                  key={item.key}
                  item={item}
                  picks={picks}
                  update={update}
                  open={openKey === item.key}
                  onOpen={open}
                />
              ))}
            </ul>
          )}
          {found.length > limit && (
            <Button size="tall" variant="outline" className="mt-3 w-full" onClick={() => setLimit(limit + PAGE)}>
              Show {number(Math.min(PAGE, found.length - limit))} more
            </Button>
          )}
        </section>
        {panelItem && (
          <SenderPanel item={panelItem} opened={openKey === panelItem.key} onClose={() => setOpenKey(null)} />
        )}
      </div>

      <div className="sticky bottom-3 z-20 mt-auto pt-4">
        <div className="flex items-center gap-2 rounded-3xl bg-rail py-2 pr-2.5 pl-5 text-white shadow-md">
          <p role="status" className="flex-1 font-semibold whitespace-nowrap tabular-nums">
            {chosen.length === 0
              ? "Nothing selected"
              : `${number(chosen.length)} selected`}
            {fewer >= 1 && (
              <span className="max-sm:hidden"> · about {number(Math.round(fewer))} fewer emails a month</span>
            )}
          </p>
          {chosen.length > 0 && (
            <Button
              size="tall"
              className="bg-transparent text-white hover:bg-white/15"
              onClick={() => update((p) => ({ ...p, selected: NO_PICKS.selected }))}
            >
              <X aria-hidden /> <span className="max-sm:sr-only">Clear</span>
            </Button>
          )}
          <Button
            size="tall"
            className="bg-butter text-on-tile hover:bg-butter/85"
            disabled={chosen.length === 0}
            focusableWhenDisabled
            onClick={() => setView("review")}
          >
            Review <ArrowRight aria-hidden />
          </Button>
        </div>
      </div>
    </>
  );
}
