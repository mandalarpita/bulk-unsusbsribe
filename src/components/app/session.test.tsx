import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Home } from "./home";
import { LeaveProvider } from "./leave-provider";
import { PickProvider } from "./pick-provider";
import { ScanProvider } from "./scan-provider";
import { SessionProvider } from "./session-provider";
import { TopBar } from "./site-chrome";

vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const listeners = new Set<() => void>();
  const push = (path: string) => {
    window.history.pushState(null, "", path);
    for (const listener of listeners) listener();
  };
  const router = { refresh: vi.fn(), push, replace: push };
  const watch = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  return {
    useRouter: () => router,
    usePathname: () => useSyncExternalStore(watch, () => window.location.pathname),
  };
});

const ACCESS = { token: "secret-token", expiresInMs: 3_599_000, name: "Sam", picture: null };
let access: () => Response;
let gmail: (url: string) => Response;
let ended: () => Response;

beforeEach(() => {
  access = () => Response.json(ACCESS);
  gmail = () => Response.json({});
  ended = () => Response.json({ removed: true });
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("confirm", () => true);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/api/google/token") return access();
      if (url === "/api/google/disconnect") return ended();
      if (url.includes("/profile")) return Response.json({ emailAddress: "me@example.com", messagesTotal: 1200 });
      return gmail(url);
    }),
  );
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
});

function show(missing: "everything" | "secret" | null = null) {
  return render(
    <SessionProvider missing={missing}>
      <ScanProvider>
        <LeaveProvider>
          <PickProvider>
            <TopBar />
            <main>
              <Home />
            </main>
          </PickProvider>
        </LeaveProvider>
      </ScanProvider>
    </SessionProvider>,
  );
}

const account = () => screen.findByRole("button", { name: "Account: me@example.com" });
async function disconnect() {
  await userEvent.click(await account());
  await userEvent.click(await screen.findByRole("menuitem", { name: "Disconnect" }));
}

it("shows setup steps when keys are missing", () => {
  show("everything");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Set up your Google key");
  cleanup();
  show("secret");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/One more step/);
  expect(fetch).not.toHaveBeenCalled();
});

it("offers to connect when there is no saved connection", async () => {
  access = () => new Response(null, { status: 204 });
  show();
  const link = await screen.findByRole("link", { name: "Sign in with Google" });
  expect(link.getAttribute("href")).toBe("/api/google/connect");
});

it("is still connected after a reload, without asking again", async () => {
  show();
  await account();
  cleanup();
  show();
  await account();
  expect(screen.queryByRole("link", { name: "Sign in with Google" })).toBeNull();
});

it("explains what Google sent back, and tidies the address", async () => {
  access = () => new Response(null, { status: 204 });
  window.history.replaceState(null, "", "/?problem=access-denied");
  show();
  expect(await screen.findByText("You didn't give access")).toBeTruthy();
  expect(window.location.search).toBe("");
});

it("keeps the connection when offline, and tries again", async () => {
  access = () => Response.json({ problem: "network" }, { status: 502 });
  show();
  const button = await screen.findByRole("button", { name: "Try again" });
  access = () => Response.json(ACCESS);
  await userEvent.click(button);
  await account();
});

it("says so when Google has ended the connection", async () => {
  access = () => new Response(null, { status: 401 });
  show();
  expect(await screen.findByText("Google signed you out")).toBeTruthy();
});

it("disconnects and clears the screen", async () => {
  show();
  await disconnect();
  expect(await screen.findByText("Disconnected")).toBeTruthy();
  expect(screen.queryByText(/me@example.com/)).toBeNull();
});

it("says so when Google doesn't confirm the disconnect", async () => {
  ended = () => Response.json({ removed: false });
  show();
  await disconnect();
  expect(await screen.findByText(/Google didn't confirm/)).toBeTruthy();
});

it("doesn't claim to have disconnected when the app isn't running", async () => {
  show();
  await account();
  ended = () => {
    throw new TypeError("offline");
  };
  await disconnect();
  expect(await screen.findByText("The app has stopped")).toBeTruthy();
});

const inbox = (url: string) => {
  const id = url.match(/messages\/(\w+)/)?.[1];
  if (!id) {
    const messages = url.includes("PROMOTIONS") ? [{ id: "a1" }, { id: "b1" }, { id: "a2" }] : [];
    return Response.json({ messages });
  }
  const from = id.startsWith("a") ? "Shop <hi@mail.shop.com>" : "News <news@paper.org>";
  return Response.json({
    id,
    labelIds: ["CATEGORY_PROMOTIONS", "UNREAD"],
    payload: {
      headers: [
        { name: "From", value: from },
        { name: "List-Unsubscribe", value: "<https://example.com/u>" },
      ],
    },
  });
};

const startScan = async () => userEvent.click(await screen.findByRole("button", { name: "Start checking my mailbox" }));

it("reads no emails until Start is pressed, then lists subscriptions", async () => {
  gmail = inbox;
  show();
  await screen.findByRole("button", { name: "Start checking my mailbox" });
  expect(fetch).toHaveBeenCalledTimes(2); // access, and the account check
  await startScan();
  await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your pile of mail"), {
    timeout: 4000,
  });
  await userEvent.click(screen.getByRole("button", { name: "Choose senders" }));
  expect(screen.getByRole("checkbox", { name: "Select Shop" })).toHaveProperty("checked", false);
  expect(screen.getByRole("checkbox", { name: "Select News" })).toHaveProperty("checked", false);
  expect(screen.getByText("Nothing selected")).toBeTruthy();
});

it("signs out when Google stops accepting the connection mid-scan", async () => {
  show();
  await screen.findByRole("button", { name: "Start checking my mailbox" });
  gmail = () => new Response("{}", { status: 401 });
  access = () => new Response(null, { status: 401 });
  await startScan();
  expect(await screen.findByText("Google signed you out")).toBeTruthy();
});
