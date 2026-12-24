import type { EmailRecord } from "./gmail/scan";
import { categoryOf, type Category } from "./rules";
import { senderKey } from "./senders";

export const TABS = {
  CATEGORY_PROMOTIONS: "Promotions",
  CATEGORY_UPDATES: "Updates",
  CATEGORY_SOCIAL: "Social",
  CATEGORY_FORUMS: "Forums",
  main: "Main inbox",
};
export type Tab = keyof typeof TABS;

/** Similar pastels are kept apart in this order. */
export const FLOW_ORDER: Category[] = ["shopping", "social", "finance", "travel", "work", "news", "bills", "other"];

export interface FlowDot {
  key: string;
  name: string;
  count: number;
}

export interface Flow {
  tabs: { key: Tab; count: number }[];
  categories: { key: Category; count: number; dots: FlowDot[] }[];
  links: { tab: Tab; category: Category; count: number }[];
  /** The latest emails, and the path each one took. */
  latest: { id: string; tab: Tab; category: Category; order: number }[];
}

const LATEST = 14;

const tabOf = ({ category }: EmailRecord): Tab =>
  category !== null && category !== "main" && category in TABS ? (category as Tab) : "main";

/** From Gmail's tabs to kinds of sender, one dot per sender in the order they were found. */
export function findFlow(records: EmailRecord[]): Flow {
  const tabs = new Map<Tab, number>();
  const links = new Map<string, number>();
  const senders = new Map<string, FlowDot & { category: Category }>();
  const paths = records.map((record) => {
    const tab = tabOf(record);
    const key = senderKey(record.address);
    // A sender stays where its first email put it, so dots never jump.
    let sender = senders.get(key);
    if (!sender) {
      sender = { key, name: record.name || key, count: 0, category: categoryOf(record, record.category) };
      senders.set(key, sender);
    }
    sender.count++;
    tabs.set(tab, (tabs.get(tab) ?? 0) + 1);
    const link = `${tab} ${sender.category}`;
    links.set(link, (links.get(link) ?? 0) + 1);
    return { id: record.id, tab, category: sender.category };
  });

  const shown = (Object.keys(TABS) as Tab[]).filter((tab) => tab !== "main" || tabs.has(tab));
  const all = [...senders.values()];
  return {
    tabs: shown.map((key) => ({ key, count: tabs.get(key) ?? 0 })),
    categories: FLOW_ORDER.map((key) => {
      const dots = all.filter((sender) => sender.category === key);
      return { key, count: dots.reduce((sum, dot) => sum + dot.count, 0), dots };
    }),
    links: shown.flatMap((tab) =>
      FLOW_ORDER.map((category) => ({ tab, category, count: links.get(`${tab} ${category}`) ?? 0 })),
    ),
    latest: paths.map((path, order) => ({ ...path, order })).slice(-LATEST),
  };
}

export interface Row {
  top: number;
  height: number;
  /** The coloured part, in the middle of the row. */
  barTop: number;
  bar: number;
}

const GAP = 10;
const MIN_ROW = 42;

/** Rows for both sides, at one scale, so equal thickness always means equal counts. */
export function layoutRows(sides: number[][], height: number): Row[][] {
  const needed = (counts: number[], scale: number) =>
    counts.reduce((sum, count) => sum + Math.max(MIN_ROW, count * scale), GAP * (counts.length - 1));
  let [low, high] = [0, height];
  for (let i = 0; i < 40; i++) {
    const scale = (low + high) / 2;
    if (sides.every((counts) => needed(counts, scale) <= height)) low = scale;
    else high = scale;
  }
  return sides.map((counts) => {
    const spare = Math.max(height - needed(counts, low), 0) / counts.length;
    let top = 0;
    return counts.map((count) => {
      const bar = count * low;
      const row = Math.max(MIN_ROW, bar) + spare;
      const placed = { top, height: row, barTop: top + (row - bar) / 2, bar };
      top += row + GAP;
      return placed;
    });
  });
}
