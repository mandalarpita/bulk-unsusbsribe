import { findLogo } from "@/lib/server/logo";

const DAY = 24 * 60 * 60;

export async function GET(request: Request): Promise<Response> {
  // Pictures carry no Origin header, so this is how other websites are kept out.
  if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
  const logo = await findLogo(new URL(request.url).searchParams.get("domain") ?? "");
  if (!logo) {
    return new Response(null, { status: 404, headers: { "Cache-Control": `private, max-age=${DAY}` } });
  }
  return new Response(new Uint8Array(logo.body), {
    headers: { "Content-Type": logo.type, "Cache-Control": `private, max-age=${30 * DAY}` },
  });
}
