import { parseClientId, parseClientSecret } from "@/lib/google/client-id";
import { isSameOrigin } from "@/lib/server/same-origin";
import { saveKey } from "@/lib/server/save-key";

/** Saves the Google key from the setup page, on this computer only. */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null);
  const id = parseClientId(typeof body?.id === "string" ? body.id : undefined);
  const secret = parseClientSecret(typeof body?.secret === "string" ? body.secret : undefined);
  if (!id || !secret) return Response.json({ wrong: id ? "secret" : "id" }, { status: 400 });
  try {
    await saveKey(id, secret);
  } catch {
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
