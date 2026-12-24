"use client";

import { Search } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { usePicks } from "./pick-provider";
import { ScanProblemAlert } from "./scan-problem";
import { useScan } from "./scan-provider";
import { AccountMenu } from "./site-chrome";
import { SortingArt } from "./sorting-art";

export function StartScreen() {
  const { scan, start } = useScan();
  const { setView } = usePicks();
  const [includePersonal, setIncludePersonal] = useState(scan.includePersonal);

  return (
    <>
      <div className="flex justify-end">
        <AccountMenu />
      </div>
      <div className="m-auto grid w-full max-w-5xl items-center gap-8 py-6 md:grid-cols-2">
        <div>
          <h1 tabIndex={-1} className="text-4xl leading-tight font-semibold text-balance outline-none sm:text-5xl">
            Find your subscriptions
          </h1>
          <ScanProblemAlert className="mt-5" />
          <label className="mt-6 flex min-h-11 w-fit cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={includePersonal}
              onChange={(event) => setIncludePersonal(event.target.checked)}
              className="checkbox size-5 shrink-0"
            />
            Also check my main inbox
          </label>
          <Button
            size="tall"
            className="mt-4 h-13 px-7 text-lg"
            onClick={() => {
              setView("scan");
              start({ includePersonal });
            }}
          >
            <Search aria-hidden /> Start checking my mailbox
          </Button>
          <details className="mt-6 max-w-md text-muted-foreground">
            <summary className="min-h-11 w-fit cursor-pointer py-2.5 font-semibold text-foreground">Learn more</summary>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Checks your newest 1,000 emails in about 4 minutes. You can check more after that.</li>
              <li>Looks at the Promotions, Updates, Forums and Social tabs.</li>
              <li>Checking the main inbox also looks at who you write to, so those senders are kept.</li>
              <li>Reads senders, subjects and dates, never the text of an email.</li>
            </ul>
          </details>
        </div>
        <SortingArt className="w-full max-md:order-first max-md:mx-auto max-md:max-w-72" />
      </div>
    </>
  );
}
