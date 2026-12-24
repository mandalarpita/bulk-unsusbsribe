import { gmailGet, type GmailContext } from "./api";
import { decodeWords, parseAddresses, parseFrom } from "./headers";

/** How many emails one batch checks, unless the user asks for all of them. */
export const BATCH = 1000;
export const SENT_LIMIT = 500;
/** Listing is quick (500 at a time), but it has to end somewhere. */
const LIST_LIMIT = 100_000;

const LIST_UNITS = 5;
const GET_UNITS = 20;
const WORKERS = 6;
/** The tabs Gmail files automated mail under. People's messages go to Primary. */
const TABS = ["CATEGORY_PROMOTIONS", "CATEGORY_UPDATES", "CATEGORY_FORUMS", "CATEGORY_SOCIAL"];
const RECEIVED_HEADERS = ["From", "Subject", "Date", "List-Id", "List-Unsubscribe", "List-Unsubscribe-Post"];

/** What we keep about one received email, in this browser only. */
export interface EmailRecord {
  id: string;
  name: string;
  address: string;
  subject: string;
  date: number | null;
  unread: boolean;
  starred: boolean;
  important: boolean;
  category: string | null;
  listId: string | null;
  listUnsubscribe: string;
  listUnsubscribePost: string | null;
}

export interface ScanTotals {
  /** Emails this scan will check. */
  batch: number;
  /** Received emails in the places we look, checked or not. */
  mailbox: number;
  /** How many of those were checked before this scan. */
  before: number;
}

export interface ScanEvents {
  /** How many different emails have been found while listing the mailbox. */
  onListing: (found: number) => void;
  onTotal: (totals: ScanTotals) => void;
  /** One email checked. `email` is null if it isn't from a subscription. */
  onChecked: (id: string, email: EmailRecord | null, wroteTo: string[]) => void;
}

/** The newest emails in each place, to recognise what's new next time. */
export type Tops = Record<string, string[]>;

export interface Coverage {
  /** Everything that arrived since the last time this was true has been checked. */
  caughtUp: boolean;
  /** There was no earlier point to join up with, and older emails are left. */
  restarted: boolean;
  tops: Tops;
}

const TOPS = 20;

export function coverageOf(lists: Record<string, string[]>, checked: ReadonlySet<string>, before: Tops = {}): Coverage {
  let caughtUp = true;
  let restarted = false;
  for (const [label, ids] of Object.entries(lists)) {
    const known = new Set(before[label]);
    const joint = ids.findIndex((id) => known.has(id));
    const done = (some: string[]) => some.every((id) => checked.has(id));
    if (joint >= 0) caughtUp &&= done(ids.slice(0, joint));
    else restarted ||= !done(ids);
  }
  const tops = Object.fromEntries(Object.entries(lists).map(([label, ids]) => [label, ids.slice(0, TOPS)]));
  return { caughtUp, restarted, tops };
}

interface Message {
  id: string;
  labelIds?: string[];
  payload?: { headers?: { name: string; value: string }[] };
}

async function listIds(
  context: GmailContext,
  label: string,
  limit: number,
  onPage: (ids: string[]) => void = () => {},
): Promise<string[]> {
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const params: [string, string][] = [
      ["labelIds", label],
      ["maxResults", String(Math.min(500, limit - ids.length))],
      ["fields", "messages/id,nextPageToken"],
    ];
    if (pageToken) params.push(["pageToken", pageToken]);
    const page = await gmailGet<{ messages?: { id: string }[]; nextPageToken?: string }>(
      context,
      "messages",
      params,
      LIST_UNITS,
    );
    const found = (page?.messages ?? []).map(({ id }) => id);
    ids.push(...found);
    onPage(found);
    pageToken = page?.nextPageToken;
  } while (pageToken && ids.length < limit);
  return ids;
}

/**
 * Takes turns between the lists, newest first, so a very full Promotions tab
 * can't crowd out the others. An email in two lists is counted once.
 */
export function takeTurns(lists: string[][], limit: number): string[] {
  const taken = new Set<string>();
  const queues = lists.map((list) => list.values());
  let open = queues;
  while (open.length > 0 && taken.size < limit) {
    open = open.filter((queue) => {
      if (taken.size >= limit) return false;
      for (const id of queue) {
        if (!taken.has(id)) {
          taken.add(id);
          return true;
        }
      }
      return false;
    });
  }
  return [...taken];
}

function getMessage(context: GmailContext, id: string, headers: string[]) {
  return gmailGet<Message>(
    context,
    `messages/${id}`,
    [
      ["format", "metadata"],
      ...headers.map((name): [string, string] => ["metadataHeaders", name]),
      // Leaves out Gmail's short preview of the email text.
      ["fields", "id,labelIds,payload/headers"],
    ],
    GET_UNITS,
  );
}

/** Only emails with unsubscribe details count: the rest aren't subscriptions. */
export function toRecord(message: Message): EmailRecord | null {
  const header = (name: string) =>
    message.payload?.headers?.find((h) => h.name.toLowerCase() === name)?.value ?? null;
  const labels = message.labelIds ?? [];
  const from = parseFrom(header("from") ?? "");
  const listUnsubscribe = header("list-unsubscribe");
  if (!from || !listUnsubscribe || labels.includes("SENT")) return null;

  const date = Date.parse(header("date") ?? "");
  return {
    id: message.id,
    ...from,
    subject: decodeWords(header("subject") ?? "")
      .replace(/[\p{Cc}\p{Cf}]/gu, " ")
      .trim()
      .slice(0, 200),
    date: Number.isNaN(date) ? null : Math.min(date, Date.now()),
    unread: labels.includes("UNREAD"),
    starred: labels.includes("STARRED"),
    important: labels.includes("IMPORTANT"),
    category: labels.find((label) => label.startsWith("CATEGORY_")) ?? null,
    listId: header("list-id"),
    listUnsubscribe,
    listUnsubscribePost: header("list-unsubscribe-post"),
  };
}

export interface ScanOptions {
  /** Also check the main inbox, and who the user has written to. */
  includePersonal: boolean;
  /** Emails checked in earlier scans, which are skipped. */
  seen: ReadonlySet<string>;
  /** The most received emails to check. */
  limit: number;
  /** From the last time everything new was checked. */
  tops?: Tops;
}

export async function scanMailbox(
  context: GmailContext,
  { includePersonal, seen, limit, tops }: ScanOptions,
  events: ScanEvents,
): Promise<Coverage> {
  const labels = includePersonal ? [...TABS, "INBOX"] : TABS;
  const mailbox = new Set<string>();
  const onPage = (ids: string[]) => {
    for (const id of ids) mailbox.add(id);
    events.onListing(mailbox.size);
  };
  const [sent, ...received] = await Promise.all([
    includePersonal ? listIds(context, "SENT", SENT_LIMIT) : [],
    ...labels.map((label) => listIds(context, label, LIST_LIMIT, onPage)),
  ]);
  const isNew = (id: string) => !seen.has(id);
  // Lists are newest first, so mail that arrived since last time comes before older mail.
  const receivedIds = takeTurns(received.map((ids) => ids.filter(isNew)), limit);
  const sentIds = sent.filter(isNew);

  // Mix sent mail in evenly, so stopping early still leaves a fair picture.
  const jobs = [
    ...receivedIds.map((id, i) => ({ id, sent: false, at: (i + 1) / receivedIds.length })),
    ...sentIds.map((id, i) => ({ id, sent: true, at: (i + 1) / sentIds.length })),
  ].sort((a, b) => a.at - b.at);
  events.onTotal({
    batch: jobs.length,
    mailbox: mailbox.size,
    before: [...mailbox].filter((id) => seen.has(id)).length,
  });

  const queue = jobs.values();
  const work = async () => {
    for (const job of queue) {
      const message = await getMessage(context, job.id, job.sent ? ["To"] : RECEIVED_HEADERS);
      if (job.sent) {
        const to = message?.payload?.headers?.map((h) => h.value).join(",") ?? "";
        events.onChecked(job.id, null, parseAddresses(to));
      } else {
        events.onChecked(job.id, message && toRecord(message), []);
      }
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, work));
  return coverageOf(
    Object.fromEntries(labels.map((label, i) => [label, received[i]])),
    new Set([...seen, ...receivedIds]),
    tops,
  );
}
