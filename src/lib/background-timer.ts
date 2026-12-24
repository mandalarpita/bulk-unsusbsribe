/** Like setTimeout, but it keeps its pace while the tab is in the background. */
let worker: Worker | null | undefined;
let nextId = 0;
const waiting = new Map<number, () => void>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === "undefined") return (worker = null);
  try {
    worker = new Worker("/timer-worker.js");
    worker.onmessage = ({ data }: MessageEvent<number>) => {
      const go = waiting.get(data);
      waiting.delete(data);
      go?.();
    };
    // If the worker can't run, let everything waiting carry on and use normal timers.
    worker.onerror = () => {
      worker = null;
      for (const [id, go] of [...waiting]) {
        waiting.delete(id);
        go();
      }
    };
  } catch {
    worker = null;
  }
  return worker;
}

/** Returns a function that cancels it. */
export function setBackgroundTimeout(done: () => void, ms: number): () => void {
  const timer = getWorker();
  if (!timer) {
    const id = setTimeout(done, ms);
    return () => clearTimeout(id);
  }
  const id = nextId++;
  waiting.set(id, done);
  timer.postMessage({ id, ms });
  return () => void waiting.delete(id);
}
