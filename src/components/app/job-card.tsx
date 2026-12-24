"use client";

import {
  Check,
  CircleAlert,
  ExternalLink as ExternalIcon,
  Hand,
  Heart,
  LoaderCircle,
  MailMinus,
  MailWarning,
  RotateCcw,
} from "lucide-react";
import { useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { FAIL_REASONS } from "@/lib/one-click-result";
import { setKept } from "@/lib/picks";
import { canLeave } from "@/lib/subscriptions";
import type { NewAddress, Stage, Tracked } from "@/lib/tracking";
import { composeLink } from "@/lib/unsubscribe";
import { cn } from "@/lib/utils";
import { useLeave, type Job } from "./leave-provider";
import { usePicks } from "./pick-provider";
import { logoDomain, SenderLogo } from "./sender-logo";
import { formatDate } from "./subscription-details";

const STATUS = {
  sending: { text: "Sending…", icon: LoaderCircle, style: "text-muted-foreground" },
  sent: { text: "Request sent", icon: Check, style: "" },
  "needs-you": { text: "Needs you", icon: Hand, style: "" },
  failed: { text: "Failed", icon: CircleAlert, style: "text-destructive" },
};

/** Asked, waiting, then what happened. */
function Stages({ asked, stage }: { asked: number; stage: Stage }) {
  const waiting = stage.name === "waiting";
  const still = stage.name === "still";
  const steps = [
    { label: `Asked ${formatDate(asked)}`, bar: "bg-sky" },
    { label: "Waiting", bar: "bg-sky", current: waiting },
    {
      label: still ? "Still emailing" : "Stopped",
      bar: waiting ? "bg-muted" : still ? "bg-(--flow-rose)" : "bg-(--flow-mint)",
      current: !waiting,
    },
  ];
  return (
    <div>
      <ol className="grid grid-cols-3 gap-1.5 text-xs">
        {steps.map(({ label, bar, current }, i) => (
          <li key={i} aria-current={current ? "step" : undefined}>
            <span aria-hidden className={cn("mb-1.5 block h-1.5 rounded-full", bar)} />
            <span className={current ? "font-bold" : "text-muted-foreground"}>
              {label}
              {i === 2 && waiting && <span className="sr-only">, not known yet</span>}
            </span>
          </li>
        ))}
      </ol>
      <p className={cn("mt-3 text-sm font-semibold", still && "text-destructive")}>
        {stage.name === "waiting"
          ? stage.due
            ? "Check your new emails to find out"
            : `We'll know by ${formatDate(stage.by)}`
          : stage.name === "still"
            ? `Emailed again ${formatDate(stage.lastEmail)}`
            : `No emails since ${formatDate(stage.since)}`}
      </p>
    </div>
  );
}

/** The same company, writing from an address that was never asked. */
function NewAddressFlag({ name, found: { item, list } }: { name: string; found: NewAddress }) {
  const { update, setView } = usePicks();
  return (
    <div className="rounded-xl bg-butter p-3 text-on-tile">
      <p className="flex gap-2 text-sm font-semibold">
        <MailWarning aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0">
          {name} is emailing you from another address
          <span className="block font-medium break-all">{list.address}</span>
        </span>
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {canLeave(list) && (
          <Button
            size="tall"
            variant="tile"
            onClick={() => {
              update((picks) => ({ ...picks, selected: new Set([...picks.selected, list.id]) }));
              setView("review");
            }}
          >
            <MailMinus aria-hidden /> Leave this too
            <span className="sr-only"> {list.address}</span>
          </Button>
        )}
        <Button size="tall" variant="tile" onClick={() => update((picks) => setKept(picks, item, true))}>
          <Heart aria-hidden /> Keep
          <span className="sr-only"> {list.address}</span>
        </Button>
      </div>
    </div>
  );
}

/** One request. `stage` says what came of it, once it was accepted. */
export function JobCard({ job, stage, found }: { job: Job; stage?: Stage; found?: NewAddress }) {
  const { retry, markDone } = useLeave();
  const [opened, setOpened] = useState(false);
  const { list, sender, status, reason } = job;
  const { icon: Icon, style, text } = STATUS[status];
  const still = stage?.name === "still";
  const method = still ? stage.method : list.method;
  const byEmail = method.kind === "email";
  const open = status === "needs-you" || status === "failed" || still;
  const link =
    !open || method.kind === "none" || reason === "unsafe"
      ? null
      : byEmail
        ? composeLink(method.url)
        : method.url;
  const canRetry = open && method.kind === "one-click" && status !== "needs-you";

  return (
    <li className="flex flex-col gap-3 rounded-2xl bg-card p-4">
      <div className="flex items-center gap-3">
        <SenderLogo name={sender.name} domain={logoDomain(sender.key)} />
        <div className="min-w-0 flex-1">
          <p className="font-bold break-words">{sender.name}</p>
          <p className="text-sm break-all text-muted-foreground">{list.address}</p>
        </div>
      </div>
      {stage ? (
        <Stages asked={job.at} stage={stage} />
      ) : (
        <p className={cn("flex items-center gap-1.5 text-sm font-semibold", style)}>
          <Icon aria-hidden className={cn("size-4 shrink-0", status === "sending" && "animate-spin")} />
          {text}
          {opened && status === "needs-you" && <span className="font-medium">· opened</span>}
        </p>
      )}
      {found && <NewAddressFlag name={sender.name} found={found} />}
      {reason && <p className="text-sm">{FAIL_REASONS[reason]}</p>}
      {(link || canRetry) && (
        <div className="mt-auto flex flex-wrap gap-2">
          {canRetry && (
            <Button size="tall" variant="secondary" onClick={() => retry([list.id], method)}>
              <RotateCcw aria-hidden /> {still ? "Ask again" : "Retry"}
              <span className="sr-only"> {sender.name}</span>
            </Button>
          )}
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpened(true)}
              className={buttonVariants({ variant: status === "needs-you" && !opened ? "default" : "outline", size: "tall" })}
            >
              <ExternalIcon aria-hidden /> {byEmail ? "Write the email" : "Open their page"}
              <span className="sr-only"> for {sender.name} (opens in a new tab)</span>
            </a>
          )}
          {link && (opened || status === "needs-you") && (
            <Button size="tall" variant={opened ? "default" : "outline"} onClick={() => markDone(list.id)}>
              <Check aria-hidden /> I&rsquo;ve done it
              <span className="sr-only"> {sender.name}</span>
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function JobGroup({
  title,
  jobs,
  tracked,
  action,
}: {
  title: string;
  jobs: Job[];
  tracked?: Tracked;
  action?: React.ReactNode;
}) {
  if (jobs.length === 0) return null;
  return (
    <section className="mb-7">
      <div className="flex min-h-11 flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">
          {title} <span className="font-medium text-muted-foreground">({jobs.length})</span>
        </h2>
        {action}
      </div>
      <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-3">
        {jobs.map((job) => (
          <JobCard
            key={job.list.id}
            job={job}
            stage={tracked?.stages.get(job.list.id)}
            found={tracked?.newAddresses.get(job.list.id)}
          />
        ))}
      </ul>
    </section>
  );
}
