import type { Metadata, Viewport } from "next";
import { connection } from "next/server";

import { LeaveProvider } from "@/components/app/leave-provider";
import { PickProvider } from "@/components/app/pick-provider";
import { ScanProvider } from "@/components/app/scan-provider";
import { SessionProvider } from "@/components/app/session-provider";
import { Rail } from "@/components/app/site-chrome";
import { parseClientId, parseClientSecret } from "@/lib/google/client-id";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Bulk Unsubscribe", template: "%s · Bulk Unsubscribe" },
  description: "See who fills your inbox, and unsubscribe from many senders at once.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#2b2b2e" },
    { media: "(prefers-color-scheme: dark)", color: "#101012" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection(); // render per request: the security nonce changes each time
  const hasId = parseClientId(process.env.GOOGLE_CLIENT_ID) !== null;
  const hasSecret = parseClientSecret(process.env.GOOGLE_CLIENT_SECRET) !== null;

  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full bg-rail max-md:flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-card focus:px-4 focus:py-2 focus:shadow"
        >
          Skip to content
        </a>
        <SessionProvider missing={!hasId ? "everything" : !hasSecret ? "secret" : null}>
          <ScanProvider>
            <LeaveProvider>
              <PickProvider>
                <Rail />
                <main
                  id="main"
                  tabIndex={-1}
                  className="flex min-w-0 flex-1 flex-col rounded-t-3xl bg-background px-4 py-5 outline-none sm:px-7 md:rounded-l-3xl md:rounded-tr-none"
                >
                  {children}
                </main>
              </PickProvider>
            </LeaveProvider>
          </ScanProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
