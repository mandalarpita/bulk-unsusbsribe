import { ConnectError, type ConnectProblem } from "@/lib/google/auth";
import { callbackUrl, finishSignIn, readKeys } from "@/lib/server/google";
import { connectionCookie, noSignInCookie, readSignIn } from "@/lib/server/session-cookie";

function goHome(cookies: string[], problem?: ConnectProblem): Response {
  const headers = new Headers({
    Location: problem ? `/?problem=${problem}` : "/",
    "Cache-Control": "no-store",
  });
  for (const cookie of [noSignInCookie(), ...cookies]) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

/** Google sends the browser back here. */
export async function GET(request: Request): Promise<Response> {
  const keys = readKeys();
  if (!keys) return goHome([]);
  const params = new URL(request.url).searchParams;
  const signIn = readSignIn(request, keys.cookieSecret);
  // Without this check, a website could connect this app to someone else's account.
  if (!signIn || params.get("state") !== signIn.state) return goHome([], "unknown");
  if (params.get("error")) {
    return goHome([], params.get("error") === "access_denied" ? "access-denied" : "unknown");
  }

  try {
    const connection = await finishSignIn(keys, callbackUrl(request), params.get("code") ?? "", signIn.verifier);
    return goHome([connectionCookie(connection, keys.cookieSecret)]);
  } catch (error) {
    return goHome([], error instanceof ConnectError ? error.problem : "unknown");
  }
}
