"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition, type FormEvent, type ReactNode } from "react";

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

/** The address Google sends people back to. It depends on how the app was started. */
function Redirect() {
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000",
  );
  return <Code>{origin}/api/google/callback</Code>;
}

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
        Authorized redirect URIs, add <Redirect />
      </>
    ),
  },
];

/** For people who set the app up before it could stay connected. */
const SECRET_STEPS: Step[] = [
  {
    title: "Add a redirect address",
    body: (
      <>
        Open <ExternalLink href={`${CONSOLE}/auth/clients`}>your client</ExternalLink>. Under Authorized redirect URIs,
        add <Redirect /> and save.
      </>
    ),
  },
  { title: "Copy a client secret", body: "On the same page, add a secret and copy it. Google shows it only once." },
  PRODUCTION,
];

const PROBLEMS = {
  file: "That file isn’t a Google key. Pick the one you downloaded from your client.",
  id: "That doesn’t look like a client ID. It ends in .apps.googleusercontent.com.",
  secret: "That doesn’t look like a client secret. It usually starts with GOCSPX-.",
  save: "The key couldn’t be saved. Check that the app is still running, then try again.",
};

const FIELD = "mt-1 h-12 w-full rounded-md border border-input bg-card px-3 font-mono text-sm";

function KeyForm() {
  const router = useRouter();
  const [id, setId] = useState("");
  const [secret, setSecret] = useState("");
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const [saving, startSaving] = useTransition();

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { web, installed } = JSON.parse(await file.text());
      const key = web ?? installed;
      if (typeof key.client_id !== "string" || typeof key.client_secret !== "string") throw new Error();
      setId(key.client_id);
      setSecret(key.client_secret);
      setProblem(null);
    } catch {
      setProblem("file");
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    startSaving(async () => {
      setProblem(null);
      try {
        const response = await fetch("/api/setup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, secret }),
        });
        if (response.ok) return router.refresh(); // the sign-in screen replaces this one
        setProblem(response.status === 400 ? (await response.json()).wrong : "save");
      } catch {
        setProblem("save");
      }
    });
  };

  return (
    <form onSubmit={save} className="mt-5 space-y-4 rounded-lg bg-card p-4 sm:p-5 text-card-foreground">
      <h2 className="text-lg font-semibold">Add your key</h2>
      <label className="block font-semibold">
        Choose the file you downloaded from Google
        <input
          type="file"
          accept=".json,application/json"
          onChange={(event) => void readFile(event.target.files?.[0])}
          className="mt-1 block w-full font-normal file:mr-3 file:h-11 file:cursor-pointer file:rounded-md file:border-0 file:bg-muted file:px-4 file:font-semibold file:text-card-foreground"
        />
      </label>
      <p className="text-muted-foreground">Or paste the two values.</p>
      <label className="block font-semibold">
        Client ID
        <input
          value={id}
          onChange={(event) => setId(event.target.value)}
          required
          autoComplete="off"
          spellCheck={false}
          className={FIELD}
        />
      </label>
      <label className="block font-semibold">
        Client secret
        <input
          type="password"
          value={secret}
          onChange={(event) => setSecret(event.target.value)}
          required
          autoComplete="off"
          className={FIELD}
        />
      </label>
      <p role="alert" className="font-semibold text-destructive empty:hidden">
        {problem && PROBLEMS[problem]}
      </p>
      <Button type="submit" disabled={saving} focusableWhenDisabled>
        {saving ? "Saving…" : "Save and continue"} <ArrowRight aria-hidden />
      </Button>
      <p className="text-muted-foreground">
        The key is saved on this computer only. Don&rsquo;t paste it into a chat or share it.
      </p>
    </form>
  );
}

export function SetupScreen({ missing }: { missing: Missing }) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <Heading>{missing === "secret" ? "One more step to stay connected" : "Set up your Google key"}</Heading>
      <ol className="divide-y rounded-lg bg-card px-6 text-card-foreground">
        {(missing === "secret" ? SECRET_STEPS : ALL_STEPS).map(({ title, body }, index) => (
          <li key={title} className="flex gap-4 py-4">
            <span aria-hidden className="display w-9 shrink-0 text-5xl tabular-nums">
              {index + 1}
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold">{title}</h2>
              <p className="mt-0.5 leading-relaxed text-muted-foreground">{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <KeyForm />
      <details className="mt-4">
        <summary className="min-h-11 w-fit cursor-pointer py-2.5 font-semibold">Learn more</summary>
        <p>
          With your own key, nobody else sits between this app and your Gmail. When you connect, Google will say it
          hasn&rsquo;t verified the app. That&rsquo;s expected, because the app is your own project. Check that the
          project name is yours, then continue.
        </p>
      </details>
    </div>
  );
}
