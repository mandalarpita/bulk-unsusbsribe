"use client";

import { LoaderCircle, LogIn, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import type { ConnectProblem } from "@/lib/google/auth";
import { Hero } from "./hero";
import { useSession, type Notice, type SessionState } from "./session-provider";
import { CONNECTIONS_URL, ExternalLink } from "./site-chrome";

const PROBLEMS: Record<ConnectProblem, { title: string; body: ReactNode }> = {
  "access-denied": {
    title: "You didn't give access",
    body: "Nothing was read. Connect again if you change your mind.",
  },
  "scope-missing": {
    title: "The Gmail permission wasn't included",
    body: "Connect again and allow the app to view your email message metadata. The app can't find subscriptions without it.",
  },
  "api-disabled": {
    title: "The Gmail API is turned off",
    body: (
      <>
        Turn it on in{" "}
        <ExternalLink href="https://console.cloud.google.com/apis/library/gmail.googleapis.com">
          your Google Cloud project
        </ExternalLink>
        , wait a minute, then connect again.
      </>
    ),
  },
  "rate-limited": {
    title: "Gmail asked us to slow down",
    body: "Wait a minute, then connect again.",
  },
  "bad-secret": {
    title: "Google didn't accept the client secret",
    body: "Start the app with its setup command to enter the key again. For npx, that's npx bulk-unsubscribe setup. In a copy of the code, it's npm run setup.",
  },
  "app-offline": {
    title: "The app has stopped",
    body: "Start it again the way you did before, then try again. If you were disconnecting, press Disconnect once more.",
  },
  network: {
    title: "Couldn't reach Google",
    body: "Check your internet connection, then try again. Your results are safe.",
  },
  unknown: {
    title: "Something went wrong while connecting",
    body: "Please try again.",
  },
};

const NOTICES: Record<Notice, { title: string; body: ReactNode }> = {
  removing: {
    title: "Disconnecting",
    body: "Deleting your results and asking Google to remove access…",
  },
  removed: {
    title: "Disconnected",
    body: "Google removed this app's access, and the results saved here were deleted.",
  },
  "remove-unconfirmed": {
    title: "Cleared here, but Google didn't confirm",
    body: (
      <>
        The results saved here were deleted. To be sure access is gone, remove the app in{" "}
        <ExternalLink href={CONNECTIONS_URL}>your Google Account</ExternalLink>.
      </>
    ),
  },
  expired: {
    title: "Google signed you out",
    body: (
      <>
        Your results are still here. Connect again to carry on. If you use your own key and this happens every week, set your Google project to
        &ldquo;In production&rdquo; under{" "}
        <ExternalLink href="https://console.cloud.google.com/auth/audience">Audience</ExternalLink>.
      </>
    ),
  },
};

export function ConnectScreen({ state }: { state: Extract<SessionState, { status: "ready" }> }) {
  const { reload } = useSession();
  const problem = state.problem ? PROBLEMS[state.problem] : null;
  const notice = state.notice ? NOTICES[state.notice] : null;
  const message = problem ?? notice;
  // Google may still be removing access, which would cancel a new connection.
  const removing = state.notice === "removing";

  return (
    <Hero title="Unsubscribe from many senders at once">
      {/* Always in the page, so screen readers announce changes inside it. */}
      <div aria-live="polite" className="mt-6 max-w-md empty:hidden">
        {message && (
          <Alert role={undefined} variant={problem ? "destructive" : "default"}>
            <AlertTitle>{message.title}</AlertTitle>
            <AlertDescription>
              <p>{message.body}</p>
            </AlertDescription>
          </Alert>
        )}
      </div>
      <div className="mt-8">
        {removing ? (
          <Button size="big" disabled focusableWhenDisabled>
            <LoaderCircle aria-hidden className="animate-spin" /> Disconnecting…
          </Button>
        ) : state.retry ? (
          <Button size="big" onClick={reload}>
            <RotateCcw aria-hidden /> Try again
          </Button>
        ) : (
          // A plain link: this leaves the app for Google's own page.
          <a href="/api/google/connect" className={buttonVariants({ size: "big" })}>
            <LogIn aria-hidden /> Sign in with Google
          </a>
        )}
      </div>
    </Hero>
  );
}
