import { sendOneClick } from "@/lib/server/one-click";
import { isSameOrigin } from "@/lib/server/same-origin";

const MAX_BODY = 10_000;

const refuse = (status: number) => new Response(null, { status });

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse(403);
  if (request.headers.get("content-type") !== "application/json") return refuse(415);
  if (request.headers.has("authorization")) return refuse(400); // no token belongs here

  const text = await request.text();
  if (text.length > MAX_BODY) return refuse(413);
  let url: unknown;
  try {
    url = JSON.parse(text)?.url;
  } catch {
    return refuse(400);
  }
  if (typeof url !== "string") return refuse(400);

  return Response.json(await sendOneClick(url), { headers: { "Cache-Control": "no-store" } });
}
