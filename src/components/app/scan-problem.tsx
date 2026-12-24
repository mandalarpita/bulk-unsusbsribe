"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { ScanProblem } from "@/lib/gmail/api";
import { useScan } from "./scan-provider";

const PROBLEMS: Record<Exclude<ScanProblem, "signed-out">, { title: string; body: string }> = {
  "other-tab": { title: "Another tab is already checking your emails", body: "Use that tab, or close it and try again." },
  "daily-limit": { title: "Your Google project reached today's Gmail limit", body: "Try again tomorrow." },
  busy: { title: "Gmail is busy right now", body: "Wait a few minutes, then try again." },
  network: { title: "The connection to Gmail dropped", body: "Check your internet connection, then try again." },
  unknown: { title: "Something went wrong while checking", body: "Nothing in your Gmail was changed. Please try again." },
};

export function ScanProblemAlert({ className }: { className?: string }) {
  const { problem } = useScan().scan;
  if (!problem || problem === "signed-out") return null;
  return (
    <Alert variant="destructive" className={`rounded-2xl px-4 py-3 ${className ?? ""}`}>
      <AlertTitle>{PROBLEMS[problem].title}</AlertTitle>
      <AlertDescription className="text-foreground!">{PROBLEMS[problem].body}</AlertDescription>
    </Alert>
  );
}
