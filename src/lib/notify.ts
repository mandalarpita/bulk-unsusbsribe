/** "Tell me when it's done", using the computer's own notifications. */
const KEY = "bulk-unsubscribe-notify";
const listeners = new Set<() => void>();

export type NotifyState = "on" | "off" | "blocked" | "unsupported";

export function readNotify(): NotifyState {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  try {
    return Notification.permission === "granted" && window.localStorage.getItem(KEY) === "on" ? "on" : "off";
  } catch {
    return "off";
  }
}

export function watchNotify(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Must run inside a click: browsers only ask for permission then. */
export async function toggleNotify(): Promise<void> {
  const on = readNotify() === "on";
  if (!on) await Notification.requestPermission();
  try {
    if (on) window.localStorage.removeItem(KEY);
    else if (Notification.permission === "granted") window.localStorage.setItem(KEY, "on");
  } catch {
    // Storage is switched off, so this choice can't be remembered.
  }
  for (const listener of listeners) listener();
}

/** Only when the user is in another tab or another app. */
export function notify(title: string, body: string): void {
  if (document.hasFocus() || readNotify() !== "on") return;
  const notification = new Notification(title, { body, icon: "/icon.svg" });
  notification.onclick = () => {
    window.focus();
    notification.close();
  };
}
