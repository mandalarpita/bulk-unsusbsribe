"use client";

import { ChevronDown, Search } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Hero } from "./hero";
import { usePicks } from "./pick-provider";
import { ScanProblemAlert } from "./scan-problem";
import { useScan } from "./scan-provider";

export function StartScreen() {
  const { scan, start } = useScan();
  const { setView } = usePicks();
  const [includePersonal, setIncludePersonal] = useState(scan.includePersonal);

  return (
    <Hero title="Find out who fills your inbox">
      <ScanProblemAlert className="mt-6 max-w-md" />
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button
          size="big"
          onClick={() => {
            setView("scan");
            start({ includePersonal });
          }}
        >
          <Search aria-hidden /> Start checking my mailbox
        </Button>
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 font-semibold">
          <input
            type="checkbox"
            checked={includePersonal}
            onChange={(event) => setIncludePersonal(event.target.checked)}
            className="checkbox size-6 shrink-0"
          />
          Also check my main inbox
        </label>
      </div>
      <details className="group mt-4 max-w-md">
        <summary className="-ml-1 flex min-h-11 w-fit list-none items-center gap-1.5 font-semibold [&::-webkit-details-marker]:hidden">
          <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180" /> Learn more
        </summary>
        <ul className="pointer-events-auto mt-1 list-disc space-y-1.5 bg-card py-4 pr-5 pl-9 text-card-foreground">
          <li>Checks your newest 1,000 emails in about 4 minutes. You can check more after that.</li>
          <li>Looks at the Promotions, Updates, Forums and Social tabs.</li>
          <li>Checking the main inbox also looks at who you write to, so those senders are kept.</li>
          <li>Reads senders, subjects and dates, never the text of an email.</li>
        </ul>
      </details>
    </Hero>
  );
}
