import type { Metadata, Viewport } from "next";
import { connection } from "next/server";

import { LeaveProvider } from "@/components/app/leave-provider";
import { NotifyOffer } from "@/components/app/notify-offer";
import { PickProvider } from "@/components/app/pick-provider";
import { ScanProvider } from "@/components/app/scan-provider";
import { SessionProvider } from "@/components/app/session-provider";
import { TopBar } from "@/components/app/site-chrome";
import { parseClientId, parseClientSecret } from "@/lib/google/client-id";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Bulk Unsubscribe", template: "%s · Bulk Unsubscribe" },
  description: "See who fills your inbox, and unsubscribe from many senders at once.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef1f7" },
    { media: "(prefers-color-scheme: dark)", color: "#1c2131" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection(); // render per request: the security nonce changes each time
  const hasId = parseClientId(process.env.GOOGLE_CLIENT_ID) !== null;
  const hasSecret = parseClientSecret(process.env.GOOGLE_CLIENT_SECRET) !== null;

  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-3 focus:text-card-foreground"
        >
          Skip to content
        </a>
        <SessionProvider missing={!hasId ? "everything" : !hasSecret ? "secret" : null}>
          <ScanProvider>
            <LeaveProvider>
              <PickProvider>
                <TopBar />
                <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col px-4 pt-5 pb-6 panes:has-[.scroll-area]:min-h-0 panes:has-[.scroll-area]:pb-0 outline-none sm:px-7">
                  {children}
                </main>
                <NotifyOffer />
              </PickProvider>
            </LeaveProvider>
          </ScanProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
