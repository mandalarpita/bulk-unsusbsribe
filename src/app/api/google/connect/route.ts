import { callbackUrl, newSignIn, readKeys, signInUrl } from "@/lib/server/google";
import { signInCookie } from "@/lib/server/session-cookie";

/** Sends the browser to Google's sign-in page. */
export async function GET(request: Request): Promise<Response> {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "none") return new Response(null, { status: 403 });
  const keys = readKeys();
  if (!keys) return new Response(null, { status: 303, headers: { Location: "/" } });

  const signIn = newSignIn();
  return new Response(null, {
    status: 303,
    headers: {
      Location: signInUrl(keys, callbackUrl(request), signIn),
      "Set-Cookie": signInCookie(signIn, keys.cookieSecret),
      "Cache-Control": "no-store",
    },
  });
}
