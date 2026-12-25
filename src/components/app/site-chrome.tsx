"use client";

import {
  Download,
  House,
  LayoutGrid,
  LogOut,
  Mail,
  MailX,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Volume2,
  VolumeX,
  type LucideIcon,
} from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { initials } from "@/lib/senders";
import { readSound, toggleSound, watchSound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { PATHS, usePicks } from "./pick-provider";
import { useScan } from "./scan-provider";
import { useSession } from "./session-provider";
import { useDownload } from "./use-download";

export const CONNECTIONS_URL = "https://myaccount.google.com/connections";

function Tab({
  href,
  label,
  icon: Icon,
  current,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  current: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex h-12 flex-col items-center justify-center gap-0.5 rounded-md px-1.5 text-[0.68rem] font-semibold transition-colors sm:px-3 lg:h-9 lg:flex-row lg:gap-1.5 lg:text-sm",
        current ? "bg-card text-card-foreground shadow-soft" : "hover:bg-on-table/8",
      )}
    >
      <Icon aria-hidden className="size-5 lg:size-4" />
      {label}
    </Link>
  );
}

/** A postage stamp. A placeholder until the app has its own logo. */
function Mark() {
  return (
    <span aria-hidden className="stamp grid h-8 w-7 shrink-0 place-items-center [--tooth:6px] max-sm:hidden">
      <span className="absolute inset-[4px] bg-post" />
      <Mail className="relative size-3 text-white" />
    </span>
  );
}

export function TopBar() {
  const { state } = useSession();
  const { view } = usePicks();
  const { scan } = useScan();
  const home = usePathname() !== "/privacy";
  const connected = state.status === "connected";
  const scanned = connected && (scan.status === "scanning" || scan.records.length > 0);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 bg-table/95 px-4 backdrop-blur-md sm:px-7">
      <Mark />
      <span className="display mr-4 text-lg max-md:hidden">Bulk Unsubscribe</span>
      <nav aria-label="Main" className="flex min-w-0 flex-1 gap-1">
        <Tab
          href="/"
          label={connected ? "Subscriptions" : "Home"}
          icon={connected ? LayoutGrid : House}
          current={home && view !== "left" && !(scanned && view === "scan")}
        />
        {scanned && (
          <Tab href={PATHS.scan} label="Scan" icon={ScanLine} current={home && view === "scan"} />
        )}
        {connected && (
          <Tab
            href={PATHS.left}
            label="Unsubscribed"
            icon={MailX}
            current={home && view === "left"}
          />
        )}
        <Tab href="/privacy" label="Privacy" icon={ShieldCheck} current={!home} />
      </nav>
      <SoundButton />
      <AccountMenu />
    </header>
  );
}

function SoundButton() {
  const on = useSyncExternalStore(watchSound, readSound, () => false);
  return (
    <Button
      variant="ghost"
      size="icon"
      className="last:-mr-2.5 max-sm:hidden"
      aria-pressed={on}
      aria-label="Sounds"
      title={on ? "Sounds on" : "Sounds off"}
      onClick={toggleSound}
    >
      {on ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
    </Button>
  );
}

const ITEM =
  "flex h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm pointer-fine:h-9 outline-none select-none data-highlighted:bg-muted";

export function AccountMenu() {
  const { state, disconnect } = useSession();
  const { startOver } = useScan();
  const download = useDownload();
  if (state.status !== "connected") return null;
  const { emailAddress, name, picture } = state.account;

  return (
    <Menu.Root>
      <Menu.Trigger
        title={emailAddress}
        className="grid size-11 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full pointer-fine:size-8 bg-sun font-semibold text-ink"
      >
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- the image optimizer would add a step for a 44px photo
          <img src={picture} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
        ) : (
          <span aria-hidden>{initials(name ?? emailAddress)}</span>
        )}
        <span className="sr-only">Account: {emailAddress}</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={8} className="z-50">
          <Menu.Popup className="w-72 rounded-lg bg-popover p-2 text-popover-foreground shadow-float outline-none">
            <div className="px-3 py-2">
              {name && <p className="font-semibold">{name}</p>}
              <p className="text-sm break-all text-muted-foreground">{emailAddress}</p>
            </div>
            {download && (
              <Menu.Item className={ITEM} onClick={download}>
                <Download aria-hidden className="size-4" /> Download my data
              </Menu.Item>
            )}
            <Menu.Item
              className={ITEM}
              onClick={() => {
                if (window.confirm("Clear the scan results and check from the beginning?")) startOver();
              }}
            >
              <RotateCcw aria-hidden className="size-4" /> Start over
            </Menu.Item>
            <Menu.Item
              className={ITEM}
              onClick={() => {
                if (window.confirm("Disconnect Gmail and delete the results saved here?")) disconnect();
              }}
            >
              <LogOut aria-hidden className="size-4" /> Disconnect
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-semibold underline underline-offset-4"
    >
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
