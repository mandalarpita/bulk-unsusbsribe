export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.metadata";

const PROBLEMS = [
  "access-denied",
  "scope-missing",
  "api-disabled",
  "rate-limited",
  "bad-secret",
  "network",
  "app-offline",
  "unknown",
] as const;

export type ConnectProblem = (typeof PROBLEMS)[number];

export const parseProblem = (value: string | null): ConnectProblem | undefined =>
  PROBLEMS.find((problem) => problem === value);

export class ConnectError extends Error {
  constructor(readonly problem: ConnectProblem) {
    super(problem);
    this.name = "ConnectError";
  }
}

export interface AccessToken {
  token: string;
  expiresInMs: number;
  name: string | null;
  picture: string | null;
}

/**
 * Asks this app's own server for short-lived Gmail access.
 * "none": never connected here, or the cookie was cleared. "expired": Google
 * no longer accepts the saved connection.
 */
export async function fetchAccess(): Promise<AccessToken | "none" | "expired"> {
  let response: Response;
  try {
    response = await fetch("/api/google/token", {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ConnectError("app-offline");
  }
  if (response.status === 204) return "none";
  if (response.status === 401) return "expired";
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ConnectError(parseProblem(body?.problem) ?? "unknown");
  return body;
}

/** True when Google confirms that access was removed. */
export async function endAccess(): Promise<boolean> {
  try {
    const response = await fetch("/api/google/disconnect", {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) return (await response.json()).removed === true;
  } catch {
    // Falls through: the app itself didn't answer, so the cookie is still there.
  }
  throw new ConnectError("app-offline");
}
