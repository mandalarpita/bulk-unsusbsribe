"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { Missing } from "@/lib/google/client-id";
import { Heading } from "./heading";
import { ExternalLink } from "./site-chrome";

const CONSOLE = "https://console.cloud.google.com";

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.9em] break-all select-all">
      {children}
    </code>
  );
}

interface Step {
  title: string;
  body: ReactNode;
}

const PRODUCTION: Step = {
  title: "Set the project to “In production”",
  body: (
    <>
      Open <ExternalLink href={`${CONSOLE}/auth/audience`}>Audience</ExternalLink> and press Publish app. Only you
      have the key, so nobody else gets in. If you leave it in Testing, Google signs you out every 7 days.
    </>
  ),
};

const redirect = <Code>http://localhost:3000/api/google/callback</Code>;

const PASTE: Step = {
  title: "Paste them into the app",
  body: (
    <>
      In a second terminal, in this app&rsquo;s folder, run <Code>npm run setup</Code>. Never share the secret.
    </>
  ),
};

const ALL_STEPS: Step[] = [
  {
    title: "Make a Google Cloud project",
    body: (
      <>
        <ExternalLink href={`${CONSOLE}/projectcreate`}>Create a project</ExternalLink>. Any name works.
      </>
    ),
  },
  {
    title: "Turn on the Gmail API",
    body: (
      <>
        Open the{" "}
        <ExternalLink href={`${CONSOLE}/apis/library/gmail.googleapis.com`}>Gmail API page</ExternalLink> and press
        Enable.
      </>
    ),
  },
  {
    title: "Fill in the sign-in form",
    body: (
      <>
        Open the <ExternalLink href={`${CONSOLE}/auth/overview`}>Google Auth Platform</ExternalLink> and choose
        External.
      </>
    ),
  },
  PRODUCTION,
  {
    title: "Create a client ID and secret",
    body: (
      <>
        <ExternalLink href={`${CONSOLE}/auth/clients`}>Create a client</ExternalLink> of type Web application. Under
        Authorized redirect URIs, add {redirect}
      </>
    ),
  },
  PASTE,
];

/** For people who set the app up before it could stay connected. */
const SECRET_STEPS: Step[] = [
  {
    title: "Add a redirect address",
    body: (
      <>
        Open <ExternalLink href={`${CONSOLE}/auth/clients`}>your client</ExternalLink>. Under Authorized redirect URIs,
        add {redirect} and save.
      </>
    ),
  },
  { title: "Copy a client secret", body: "On the same page, add a secret and copy it. Google shows it only once." },
  PRODUCTION,
  PASTE,
];

export function SetupScreen({ missing }: { missing: Missing }) {
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [checking, startCheck] = useTransition();

  // If the client ID is found, the Connect screen replaces this one.
  const check = () =>
    startCheck(() => {
      router.refresh();
      setChecked(true);
    });

  return (
    <div className="mx-auto w-full max-w-3xl">
      <Heading>{missing === "secret" ? "One more step to stay connected" : "Set up your Google key"}</Heading>
      <ol className="divide-y rounded-3xl bg-card px-6">
        {(missing === "secret" ? SECRET_STEPS : ALL_STEPS).map(({ title, body }, index) => (
          <li key={title} className="flex gap-4 py-4">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full bg-butter font-bold text-on-tile tabular-nums"
            >
              {index + 1}
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold">{title}</h2>
              <p className="mt-0.5 leading-relaxed text-muted-foreground">{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <Button size="tall" disabled={checking} focusableWhenDisabled onClick={check}>
          <Check aria-hidden /> {checking ? "Checking…" : "I\u2019ve done this"}
        </Button>
        <p role="status" className="text-destructive empty:hidden">
          {checked && !checking ? "Nothing new found yet. Run npm run setup in this app\u2019s folder first." : ""}
        </p>
      </div>
      <details className="mt-4 text-muted-foreground">
        <summary className="min-h-11 w-fit cursor-pointer py-2.5 font-semibold text-foreground">Learn more</summary>
        <p>
          With your own key, nobody else sits between this app and your Gmail. When you connect, Google will say it
          hasn&rsquo;t verified the app. That&rsquo;s expected, because the app is your own project. Check that the
          project name is yours, then continue.
        </p>
      </details>
    </div>
  );
}
