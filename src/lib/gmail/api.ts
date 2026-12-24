import type { PauseGate } from "./pause";
import { type RateLimiter, sleep } from "./rate-limit";

export type ScanProblem = "signed-out" | "other-tab" | "daily-limit" | "busy" | "network" | "unknown";

export class ScanError extends Error {
  constructor(readonly problem: ScanProblem) {
    super(problem);
    this.name = "ScanError";
  }
}

export interface GmailContext {
  /** Pass true for a new one, after Gmail refused the last. Null means signed out. */
  getToken: (fresh?: boolean) => Promise<string | null>;
  limiter: RateLimiter;
  gate: PauseGate;
  signal: AbortSignal;
  /** Called with true while waiting after an error, and false once it passes. */
  onWaiting: (waiting: boolean) => void;
}

const BASE = "https://gmail.googleapis.com/gmail/v1/users/me/";
const MAX_TRIES = 6;
const MAX_WAIT_MS = 32_000;

/** Returns null when the email no longer exists. */
export async function gmailGet<T>(
  context: GmailContext,
  path: string,
  params: [string, string][],
  units: number,
): Promise<T | null> {
  const { getToken, limiter, gate, signal, onWaiting } = context;
  const url = `${BASE}${path}?${new URLSearchParams(params)}`;

  let refused = false;
  for (let attempt = 0; ; attempt++) {
    await gate.pass(signal);
    await limiter.take(units, signal);
    await gate.pass(signal); // paused while waiting for its turn

    let problem: ScanProblem = "network";
    let retryAfterMs = 0;
    try {
      const token = await getToken(refused);
      if (!token) throw new ScanError("signed-out");
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        credentials: "omit",
        signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
      });
      if (response.ok) {
        const body = (await response.json()) as T;
        onWaiting(false);
        return body;
      }
      if (response.status === 404) return null;
      if (response.status === 401) {
        // Access lasts an hour, so the first refusal only means it's time for a new one.
        if (refused) throw new ScanError("signed-out");
        refused = true;
        continue;
      }

      const details = await response.text().catch(() => "");
      if (details.includes("dailyLimitExceeded")) throw new ScanError("daily-limit");
      const slowDown =
        response.status === 429 || /rateLimitExceeded|RATE_LIMIT_EXCEEDED/i.test(details);
      if (!slowDown && response.status < 500) throw new ScanError("unknown");
      problem = "busy";
      retryAfterMs = (Number(response.headers.get("retry-after")) || 0) * 1000;
    } catch (error) {
      if (signal.aborted || error instanceof ScanError) throw error;
      // Anything else is a dropped connection or a timeout: try again.
    }

    if (attempt + 1 >= MAX_TRIES) throw new ScanError(problem);
    const backoff = Math.min(2 ** attempt * 1000 + Math.random() * 1000, MAX_WAIT_MS);
    const wait = Math.max(backoff, Math.min(retryAfterMs, 60_000));
    onWaiting(true);
    if (problem === "busy") limiter.pause(wait);
    await sleep(wait, signal);
  }
}
