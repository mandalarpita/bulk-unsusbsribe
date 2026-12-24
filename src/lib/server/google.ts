/** Google's sign-in, from this computer's server. Never log anything here. */
import { createHash, randomBytes } from "node:crypto";

import { ConnectError, GMAIL_SCOPE } from "@/lib/google/auth";
import { parseClientId, parseClientSecret } from "@/lib/google/client-id";
import type { SignIn } from "./session-cookie";

const TIMEOUT_MS = 15_000;

export interface Keys {
  id: string;
  secret: string;
  /** Seals the cookies. The command makes one per computer, because a shared key is no secret. */
  cookieSecret: string;
}

export function readKeys(): Keys | null {
  const id = parseClientId(process.env.GOOGLE_CLIENT_ID);
  const secret = parseClientSecret(process.env.GOOGLE_CLIENT_SECRET);
  return id && secret
    ? { id, secret, cookieSecret: process.env.BULK_UNSUBSCRIBE_COOKIE_SECRET || secret }
    : null;
}

/** The address registered with Google. The proxy has already checked the host. */
export const callbackUrl = (request: Request) =>
  `http://${request.headers.get("host")}/api/google/callback`;

export function newSignIn(): SignIn {
  return { state: randomBytes(24).toString("base64url"), verifier: randomBytes(48).toString("base64url") };
}

export function signInUrl(keys: Keys, redirectUri: string, { state, verifier }: SignIn): string {
  const params = new URLSearchParams({
    client_id: keys.id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: `openid profile ${GMAIL_SCOPE}`,
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    // Together these make Google hand out a connection that lasts.
    access_type: "offline",
    prompt: "select_account consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

interface TokenReply {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  id_token?: string;
  error?: string;
}

async function askForToken(keys: Keys, fields: Record<string, string>): Promise<TokenReply> {
  let reply: TokenReply | null;
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({ client_id: keys.id, client_secret: keys.secret, ...fields }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    reply = await response.json();
  } catch {
    throw new ConnectError("network");
  }
  if (reply?.error === "invalid_client") throw new ConnectError("bad-secret");
  return reply ?? {};
}

interface Profile {
  name: string | null;
  picture: string | null;
}

/** Came straight from Google over a secure connection, so it needs no signature check. */
function profileOf(idToken: string | undefined): Profile {
  try {
    return readProfile(JSON.parse(Buffer.from(idToken!.split(".")[1], "base64url").toString("utf8")));
  } catch {
    return { name: null, picture: null };
  }
}

/** Google sometimes leaves the photo out of the sign-in reply. */
export async function fetchProfile(token: string): Promise<Profile> {
  try {
    const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    return readProfile(await response.json());
  } catch {
    return { name: null, picture: null }; // only decoration
  }
}

function readProfile({ name, picture }: Record<string, unknown>): Profile {
  try {
    const safe = typeof picture === "string" && new URL(picture).origin === "https://lh3.googleusercontent.com";
    return { name: typeof name === "string" ? name : null, picture: safe ? picture : null };
  } catch {
    return { name: null, picture: null };
  }
}

export async function finishSignIn(keys: Keys, redirectUri: string, code: string, verifier: string) {
  const reply = await askForToken(keys, {
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    redirect_uri: redirectUri,
  });
  if (!reply.refresh_token) throw new ConnectError("unknown");
  if (!reply.scope?.split(" ").includes(GMAIL_SCOPE)) {
    await revoke(reply.refresh_token); // don't keep access that can't be used
    throw new ConnectError("scope-missing");
  }
  return { refreshToken: reply.refresh_token, ...profileOf(reply.id_token) };
}

/** Returns null when Google has ended the connection. */
export async function renew(keys: Keys, refreshToken: string) {
  const reply = await askForToken(keys, { grant_type: "refresh_token", refresh_token: refreshToken });
  if (reply.error === "invalid_grant") return null;
  if (!reply.access_token) throw new ConnectError("unknown");
  return { token: reply.access_token, expiresInMs: (reply.expires_in ?? 3600) * 1000 };
}

export async function revoke(token: string): Promise<boolean> {
  try {
    const response = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      body: new URLSearchParams({ token }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // 400 means the token was already dead, so there is nothing left to remove.
    return response.ok || (await response.text()).includes("invalid_token");
  } catch {
    return false;
  }
}
