import { NextResponse, type NextRequest } from "next/server";

import { buildCsp, isLocalHost } from "@/lib/security";

export function proxy(request: NextRequest) {
  // Refuse other host names, so a website can't point its own domain at this
  // computer and talk to the app.
  if (!isLocalHost(request.headers.get("host"))) {
    return new NextResponse("This app only answers on localhost.", { status: 403 });
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce, process.env.NODE_ENV === "development");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "same-origin");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
