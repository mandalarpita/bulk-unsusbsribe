import { ConnectError } from "@/lib/google/auth";

export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
}

const PROFILE_URL =
  "https://gmail.googleapis.com/gmail/v1/users/me/profile?fields=emailAddress,messagesTotal";

/** Checks that the connection works and shows which account it is for. */
export async function getProfile(token: string): Promise<GmailProfile> {
  let response: Response;
  try {
    response = await fetch(PROFILE_URL, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ConnectError("network");
  }
  if (response.ok) return response.json();

  const reasons = JSON.stringify(await response.json().catch(() => ""));
  if (/accessNotConfigured|SERVICE_DISABLED/.test(reasons)) throw new ConnectError("api-disabled");
  if (response.status === 429 || /rateLimitExceeded/i.test(reasons)) {
    throw new ConnectError("rate-limited");
  }
  if (/insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/.test(reasons)) {
    throw new ConnectError("scope-missing");
  }
  throw new ConnectError("unknown");
}
