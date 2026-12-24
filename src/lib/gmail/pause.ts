/** Holds requests back while the user has paused the scan. */
export class PauseGate {
  private waiting: (() => void)[] = [];
  private paused = false;

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
    for (const go of this.waiting.splice(0)) go();
  }

  async pass(signal: AbortSignal): Promise<void> {
    while (this.paused) {
      await new Promise<void>((resolve, reject) => {
        const stop = () => reject(signal.reason);
        if (signal.aborted) return stop();
        signal.addEventListener("abort", stop, { once: true });
        this.waiting.push(() => {
          signal.removeEventListener("abort", stop);
          resolve();
        });
      });
    }
    signal.throwIfAborted();
  }
}
