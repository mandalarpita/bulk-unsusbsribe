import { isLocalHost } from "@/lib/security";

/** Only this app's own page may use the routes that change something. */
export function isSameOrigin(request: Request): boolean {
  const host = request.headers.get("host");
  const site = request.headers.get("sec-fetch-site");
  return (
    isLocalHost(host) &&
    request.headers.get("origin") === `http://${host}` &&
    (site === null || site === "same-origin")
  );
}
