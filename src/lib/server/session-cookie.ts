/**
 * The lasting Google connection, kept in one cookie. It is encrypted, page
 * scripts can't read it, and clearing cookies ends it. Never log its contents.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

export interface Connection {
  refreshToken: string;
  name: string | null;
  picture: string | null;
}

const PATH = "/api/google";
const SESSION = "bulk-unsubscribe";
const SIGN_IN = "bulk-unsubscribe-sign-in";
const YEAR = 365 * 24 * 60 * 60;

/** Tied to the client secret, so the cookie is useless without this app's folder. */
const keyOf = (secret: string, purpose: string) =>
  Buffer.from(hkdfSync("sha256", secret, "bulk-unsubscribe", purpose, 32));

export function seal(value: unknown, secret: string, purpose: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyOf(secret, purpose), iv);
  const text = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), text]).toString("base64url");
}

export function open<T>(sealed: string | null, secret: string, purpose: string): T | null {
  try {
    const bytes = Buffer.from(sealed ?? "", "base64url");
    const decipher = createDecipheriv("aes-256-gcm", keyOf(secret, purpose), bytes.subarray(0, 12), {
      authTagLength: 16,
    });
    decipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8"));
  } catch {
    return null; // missing, changed, or sealed with an older secret
  }
}

function read(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

const cookie = (name: string, value: string, maxAge: number, sameSite: "Strict" | "Lax") =>
  `${name}=${value}; Path=${PATH}; Max-Age=${maxAge}; HttpOnly; SameSite=${sameSite}`;

export const readConnection = (request: Request, secret: string) =>
  open<Connection>(read(request, SESSION), secret, "session");
export const connectionCookie = (connection: Connection, secret: string) =>
  cookie(SESSION, seal(connection, secret, "session"), YEAR, "Strict");
export const noConnectionCookie = () => cookie(SESSION, "", 0, "Strict");

/** Remembers one sign-in while the user is on Google's page. */
export interface SignIn {
  state: string;
  verifier: string;
}

export const readSignIn = (request: Request, secret: string) =>
  open<SignIn>(read(request, SIGN_IN), secret, "sign-in");
// "Lax", because the browser comes back from Google's site.
export const signInCookie = (signIn: SignIn, secret: string) =>
  cookie(SIGN_IN, seal(signIn, secret, "sign-in"), 600, "Lax");
export const noSignInCookie = () => cookie(SIGN_IN, "", 0, "Lax");
