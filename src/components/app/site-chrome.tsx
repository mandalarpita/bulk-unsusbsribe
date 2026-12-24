"use client";

import { CircleCheck, Inbox, LayoutGrid, LogOut, RotateCcw, ShieldCheck, Workflow, type LucideIcon } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { initials } from "@/lib/senders";
import { cn } from "@/lib/utils";
import { usePicks } from "./pick-provider";
import { useScan } from "./scan-provider";
import { useSession } from "./session-provider";

export const CONNECTIONS_URL = "https://myaccount.google.com/connections";

function RailLink({
  href,
  label,
  icon: Icon,
  current,
  onClick,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  current: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      aria-current={current ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "grid size-11 place-items-center rounded-full outline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-white",
        current ? "bg-white text-on-tile" : "text-white hover:bg-white/15",
      )}
    >
      <Icon aria-hidden className="size-5" />
    </Link>
  );
}

export function Rail() {
  const { state } = useSession();
  const { view, setView } = usePicks();
  const { scan } = useScan();
  const home = usePathname() === "/";
  const connected = state.status === "connected";
  const flow = connected && (scan.status === "scanning" || scan.records.length > 0);

  return (
    <nav
      aria-label="Main"
      className="flex shrink-0 items-center gap-2 bg-rail px-4 py-3 md:sticky md:top-0 md:h-dvh md:w-[76px] md:flex-col md:px-0 md:py-5"
    >
      <span aria-hidden className="grid size-11 place-items-center rounded-full bg-sky text-on-tile max-md:mr-auto md:mb-6">
        <Inbox className="size-5" />
      </span>
      <RailLink
        href="/"
        label={connected ? "Subscriptions" : "Home"}
        icon={LayoutGrid}
        current={home && view !== "left" && !(flow && view === "scan")}
        onClick={() => setView("list")}
      />
      {flow && (
        <RailLink
          href="/"
          label="Mail flow"
          icon={Workflow}
          current={home && view === "scan"}
          onClick={() => setView("scan")}
        />
      )}
      {connected && (
        <RailLink
          href="/"
          label="Unsubscribed"
          icon={CircleCheck}
          current={home && view === "left"}
          onClick={() => setView("left")}
        />
      )}
      <RailLink href="/privacy" label="Privacy" icon={ShieldCheck} current={!home} />
    </nav>
  );
}

const ITEM =
  "flex h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 outline-none select-none data-highlighted:bg-muted";

export function AccountMenu() {
  const { state, disconnect } = useSession();
  const { startOver } = useScan();
  if (state.status !== "connected") return null;
  const { emailAddress, name, picture } = state.account;

  return (
    <Menu.Root>
      <Menu.Trigger
        title={emailAddress}
        className="grid size-11 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full bg-lilac font-bold text-on-tile outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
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
          <Menu.Popup className="w-72 rounded-2xl border bg-popover p-2 shadow-lg outline-none">
            <div className="px-3 py-2">
              {name && <p className="font-semibold">{name}</p>}
              <p className="text-sm break-all text-muted-foreground">{emailAddress}</p>
            </div>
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
      className="font-semibold text-link underline underline-offset-4"
    >
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
