import { setBackgroundTimeout } from "@/lib/background-timer";

export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const stop = () => {
      cancel();
      reject(signal.reason);
    };
    const cancel = setBackgroundTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
}

/**
 * Gmail allows 6,000 units per person per minute, and reading one email's
 * details costs 20. This spends them evenly and stays just under the limit.
 */
export class RateLimiter {
  private nextFreeAt = 0;

  constructor(
    private readonly unitsPerSecond = 93,
    private readonly burstUnits = 240,
  ) {}

  async take(units: number, signal: AbortSignal): Promise<void> {
    const now = Date.now();
    const burstMs = (this.burstUnits / this.unitsPerSecond) * 1000;
    const start = Math.max(this.nextFreeAt, now - burstMs);
    this.nextFreeAt = start + (units / this.unitsPerSecond) * 1000;
    if (this.nextFreeAt > now) await sleep(this.nextFreeAt - now, signal);
    signal.throwIfAborted();
  }

  /** After Gmail says "slow down", everything waits, not only one request. */
  pause(ms: number): void {
    this.nextFreeAt = Math.max(this.nextFreeAt, Date.now() + ms);
  }
}
