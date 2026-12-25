import { CATEGORY_LABELS } from "./rules";
import type { MailingList, Subscription } from "./subscriptions";
import type { Stage } from "./tracking";
import { METHOD_LABELS } from "./unsubscribe";

export interface Request {
  list: MailingList;
  sender: Pick<Subscription, "key" | "name">;
  status: "sending" | "sent" | "needs-you" | "failed";
  at: number;
}

const STATUS = { sending: "Sending", sent: "Request sent", "needs-you": "Needs you", failed: "Failed" };
const STAGE = { waiting: "Waiting", stopped: "Stopped", still: "Still emailing" };

const HEADER = [
  "Sender",
  "Address",
  "Mailing list",
  "Category",
  "Emails checked",
  "Emails a month",
  "Sender unread %",
  "First email",
  "Last email",
  "Your choice",
  "Unsubscribe status",
  "Asked on",
  "How to unsubscribe",
];

/** The day where the person is, in a form every spreadsheet sorts correctly. */
function day(at: number | null): string {
  if (at === null) return "";
  const date = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

function cell(value: string | number): string {
  if (typeof value === "number") return String(value);
  // Senders choose their own names, and a spreadsheet would run "=..." as a formula.
  const safe = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Everything known about each mailing list, as a spreadsheet. Unsubscribe links are left out, because they work for anyone. */
export function toCsv(
  subscriptions: Subscription[],
  requests: ReadonlyMap<string, Request>,
  stages: ReadonlyMap<string, Stage>,
  picks: { selected: ReadonlySet<string>; kept: ReadonlySet<string> },
): string {
  const row = (list: MailingList, sender: Request["sender"], item?: Subscription) => {
    const request = requests.get(list.id);
    const stage = stages.get(list.id);
    return [
      sender.name,
      list.address,
      list.title ?? "",
      item ? CATEGORY_LABELS[item.category] : "",
      list.count,
      Math.round(list.perMonth * 10) / 10,
      item ? item.unreadPercent : "",
      day(list.firstReceived),
      day(list.lastReceived),
      picks.kept.has(sender.key) ? "Keep" : picks.selected.has(list.id) ? "Leave" : "",
      stage ? STAGE[stage.name] : request ? STATUS[request.status] : "",
      day(request?.at ?? null),
      METHOD_LABELS[list.method.kind],
    ];
  };

  const rows = subscriptions.flatMap((item) => item.lists.map((list) => row(list, item, item)));
  // Requests outlive the scan results they came from.
  const listed = new Set(subscriptions.flatMap((item) => item.lists.map((list) => list.id)));
  for (const { list, sender } of requests.values()) if (!listed.has(list.id)) rows.push(row(list, sender));

  // The mark at the start tells Excel that names may have accents.
  return `\uFEFF${[HEADER, ...rows].map((cells) => cells.map(cell).join(",")).join("\r\n")}\r\n`;
}
