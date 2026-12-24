/**
 * Saved results, in this browser only (IndexedDB). Disconnecting clears them.
 * Every function copes with storage being switched off: the app then simply
 * forgets everything when the page is reloaded.
 */
import type { EmailRecord, Tops } from "./gmail/scan";
import type { Covered } from "./tracking";

const NAME = "bulk-unsubscribe";
const STORES = ["emails", "seen", "requests", "facts"] as const;
type StoreName = (typeof STORES)[number];

/** Small things that aren't lists. */
export interface Facts {
  /** Whose results these are. */
  account: string;
  wroteTo: string[];
  includePersonal: boolean;
  mailbox: number;
  /** Received emails checked so far. */
  checked: number;
  /** The current run, until it's complete. */
  unfinished: (Unfinished & { stopped: boolean }) | undefined;
  /** The stretch of time with every email checked, which shows who stopped. */
  covered: Covered & { tops: Tops };
  /** What was picked, and the page that was open. */
  choices: Choices;
}

/** A run that can be carried on. */
export interface Unfinished {
  /** Received emails left in this run, or null for the whole mailbox. */
  left: number | null;
  /** Emails already checked in this run. */
  done: number;
}

export interface Choices {
  selected: string[];
  kept: string[];
  view: string;
}

let opening: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  opening ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open(NAME, 1);
      request.onupgradeneeded = () => {
        for (const store of STORES) request.result.createObjectStore(store);
      };
      request.onsuccess = () => {
        // Lets another tab with a newer version of the app take over.
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

async function run(
  stores: readonly StoreName[],
  mode: IDBTransactionMode,
  work: (store: (name: StoreName) => IDBObjectStore) => void,
): Promise<boolean> {
  const db = await open();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(stores, mode);
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = transaction.onabort = () => resolve(false);
      work((name) => transaction.objectStore(name));
    } catch {
      resolve(false);
    }
  });
}

async function readAll<T>(name: StoreName): Promise<T[]> {
  let request: IDBRequest<T[]> | undefined;
  const ok = await run([name], "readonly", (store) => {
    request = store(name).getAll();
  });
  return ok && request ? request.result : [];
}

export async function readFacts(): Promise<Partial<Facts>> {
  let keys: IDBRequest<IDBValidKey[]> | undefined;
  let values: IDBRequest<unknown[]> | undefined;
  const ok = await run(["facts"], "readonly", (store) => {
    keys = store("facts").getAllKeys();
    values = store("facts").getAll();
  });
  if (!ok) return {};
  return Object.fromEntries(keys!.result.map((key, i) => [String(key), values!.result[i]]));
}

export const readEmails = () => readAll<EmailRecord>("emails");
export const readSeen = () => readAll<string>("seen");
export const readRequests = <T>() => readAll<T>("requests");

function putFacts(store: IDBObjectStore, facts: Partial<Facts>) {
  for (const [key, value] of Object.entries(facts)) {
    if (value === undefined) store.delete(key);
    else store.put(value, key);
  }
}

export const saveFacts = (facts: Partial<Facts>) =>
  run(["facts"], "readwrite", (store) => putFacts(store("facts"), facts));

/** All in one step, so a reload never finds an email marked as checked but missing. */
export const saveChecked = (seen: string[], emails: EmailRecord[], facts: Partial<Facts>) =>
  run(["seen", "emails", "facts"], "readwrite", (store) => {
    for (const id of seen) store("seen").put(id, id);
    for (const email of emails) store("emails").put(email, email.id);
    putFacts(store("facts"), facts);
  });

export const saveRequests = (requests: { id: string; value: unknown }[]) =>
  run(["requests"], "readwrite", (store) => {
    for (const { id, value } of requests) store("requests").put(value, id);
  });

/** Forgets scan results but keeps the list of senders already left. */
export const clearScan = () =>
  run(["emails", "seen", "facts"], "readwrite", (store) => {
    for (const name of ["emails", "seen", "facts"] as const) store(name).clear();
  });

export const clearEverything = () =>
  run(STORES, "readwrite", (store) => {
    for (const name of STORES) store(name).clear();
  });
