import { ConnectError } from "@/lib/google/auth";
import { fetchProfile, readKeys, renew } from "@/lib/server/google";
import { isSameOrigin } from "@/lib/server/same-origin";
import { noConnectionCookie, readConnection } from "@/lib/server/session-cookie";

const headers = { "Cache-Control": "no-store" };

/** Gives this app's page Gmail access that lasts about an hour. */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  const keys = readKeys();
  const connection = keys && readConnection(request, keys.cookieSecret);
  if (!connection) return new Response(null, { status: 204, headers });

  try {
    const access = await renew(keys, connection.refreshToken);
    if (!access) {
      return new Response(null, { status: 401, headers: { ...headers, "Set-Cookie": noConnectionCookie() } });
    }
    let { name, picture } = connection;
    if (!picture) {
      const profile = await fetchProfile(access.token);
      name ??= profile.name;
      picture = profile.picture;
    }
    return Response.json({ ...access, name, picture }, { headers });
  } catch (error) {
    const problem = error instanceof ConnectError ? error.problem : "unknown";
    return Response.json({ problem }, { status: 502, headers });
  }
}
