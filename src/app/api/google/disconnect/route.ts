import { readKeys, revoke } from "@/lib/server/google";
import { isSameOrigin } from "@/lib/server/same-origin";
import { noConnectionCookie, readConnection } from "@/lib/server/session-cookie";

/** Forgets the connection here, and asks Google to remove its access. */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  const keys = readKeys();
  const connection = keys && readConnection(request, keys.cookieSecret);
  const removed = connection ? await revoke(connection.refreshToken) : false;
  return Response.json(
    { removed },
    { headers: { "Cache-Control": "no-store", "Set-Cookie": noConnectionCookie() } },
  );
}
