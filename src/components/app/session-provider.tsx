"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { getProfile, type GmailProfile } from "@/lib/gmail/profile";
import {
  ConnectError,
  endAccess,
  fetchAccess,
  parseProblem,
  type AccessToken,
  type ConnectProblem,
} from "@/lib/google/auth";
import type { Missing } from "@/lib/google/client-id";
import { clearEverything } from "@/lib/store";

/** Why the user is back on the Connect screen. */
export type Notice = "removing" | "removed" | "remove-unconfirmed" | "expired";

export interface Account extends GmailProfile {
  name: string | null;
  picture: string | null;
}

export type SessionState =
  | { status: "setup"; missing: Missing }
  | { status: "loading" }
  | { status: "ready"; problem?: ConnectProblem; notice?: Notice; retry?: boolean }
  | { status: "connected"; account: Account };

interface Session {
  state: SessionState;
  /** Tries the saved connection again. */
  reload: () => void;
  disconnect: () => void;
  /** Null when signed out. Throws when offline, so the caller can try again. */
  getToken: (fresh?: boolean) => Promise<string | null>;
  /** Google no longer accepts the connection. Saved results stay. */
  expire: () => void;
}

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession needs a SessionProvider");
  return session;
}

const EARLY_MS = 60_000;

/** A problem that Google's sign-in page sent back, taken out of the address. */
function takeProblem(): ConnectProblem | undefined {
  const url = new URL(window.location.href);
  const problem = parseProblem(url.searchParams.get("problem"));
  if (url.searchParams.has("problem")) window.history.replaceState(null, "", url.pathname);
  return problem;
}

/**
 * The lasting connection is an encrypted cookie that only the local server can
 * read. This holds the short-lived Gmail access, in memory only.
 */
export function SessionProvider({ missing, children }: { missing: Missing | null; children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading" });
  const access = useRef<{ token: string; until: number } | null>(null);
  const asking = useRef<Promise<AccessToken | "none" | "expired"> | null>(null);
  const problem = useRef<ConnectProblem>(undefined);

  /** Many emails are read at once, but only one request for new access goes out. */
  const ask = useCallback(() => {
    asking.current ??= fetchAccess()
      .then((reply) => {
        access.current =
          typeof reply === "string" ? null : { token: reply.token, until: Date.now() + reply.expiresInMs };
        return reply;
      })
      .finally(() => {
        asking.current = null;
      });
    return asking.current;
  }, []);

  const load = useCallback(async () => {
    problem.current ??= takeProblem();
    try {
      const reply = await ask();
      if (reply === "none") {
        await clearEverything(); // cookies were cleared, so the results go too
        return setState({ status: "ready", problem: problem.current });
      }
      if (reply === "expired") return setState({ status: "ready", notice: "expired" });
      const profile = await getProfile(reply.token);
      setState({ status: "connected", account: { ...profile, name: reply.name, picture: reply.picture } });
    } catch (error) {
      setState({
        status: "ready",
        problem: error instanceof ConnectError ? error.problem : "unknown",
        retry: true,
      });
    }
  }, [ask]);

  useEffect(() => {
    if (!missing) void Promise.resolve().then(load);
  }, [missing, load]);

  const reload = useCallback(() => {
    problem.current = undefined;
    setState({ status: "loading" });
    void load();
  }, [load]);

  const getToken = useCallback(
    async (fresh = false) => {
      const current = access.current;
      if (!fresh && current && current.until - EARLY_MS > Date.now()) return current.token;
      const reply = await ask();
      return typeof reply === "string" ? null : reply.token;
    },
    [ask],
  );

  const expire = useCallback(() => {
    access.current = null;
    setState({ status: "ready", notice: "expired" });
  }, []);

  const disconnect = useCallback(async () => {
    access.current = null;
    setState({ status: "ready", notice: "removing" });
    let next: SessionState;
    try {
      next = { status: "ready", notice: (await endAccess()) ? "removed" : "remove-unconfirmed" };
    } catch {
      next = { status: "ready", problem: "app-offline", retry: true };
    }
    await clearEverything();
    setState(next);
  }, []);

  const session = useMemo<Session>(
    () => ({
      state: missing ? { status: "setup", missing } : state,
      reload,
      disconnect: () => void disconnect(),
      getToken,
      expire,
    }),
    [missing, state, reload, disconnect, getToken, expire],
  );

  return <SessionContext value={session}>{children}</SessionContext>;
}
