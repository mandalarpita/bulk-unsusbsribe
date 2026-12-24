import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Heading } from "@/components/app/heading";
import { CONNECTIONS_URL, ExternalLink } from "@/components/app/site-chrome";

export const metadata: Metadata = { title: "Privacy" };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl bg-card p-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed">{children}</ul>
    </section>
  );
}

const Code = ({ children }: { children: ReactNode }) => (
  <code className="font-mono text-sm break-all">{children}</code>
);

export default function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <Heading>Privacy</Heading>
      <p className="mb-5 text-lg">
        This app runs on your computer. We have no server, so we never receive your emails, senders or address.
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Section title="What it reads">
          <li>
            Its Gmail permission, <Code>gmail.metadata</Code>, can&rsquo;t open the text of an email or its
            attachments.
          </li>
          <li>
            From emails in Promotions, Updates, Forums and Social: sender, subject, date, mailing list, unsubscribe
            details, and labels such as unread or starred.
          </li>
          <li>Only if you choose it: the same from your main inbox, and who your latest 500 sent emails went to.</li>
          <li>Your Google name and photo, to show which account is connected.</li>
          <li>Suggestions come from simple rules on your computer. No AI is involved.</li>
        </Section>

        <Section title="What is saved, on this computer only">
          <li>
            <strong>Your Google connection</strong>, in an encrypted cookie that page scripts can&rsquo;t read. It
            keeps you connected until you disconnect or clear your cookies.
          </li>
          <li>
            <strong>Your results</strong>, in this browser: the email details listed here, your choices, and
            the senders you&rsquo;ve left. Someone who uses this browser profile could see them.
          </li>
          <li>
            <strong>Running totals</strong>, such as how many senders you left. No names or addresses. Clear them with
            &ldquo;Clear my stats&rdquo;.
          </li>
          <li>
            <strong>Your Google client ID and secret</strong>, in a file called <Code>.env.local</Code> in the
            app&rsquo;s folder. Keep that file private.
          </li>
        </Section>

        <Section title="Who the app talks to">
          <li>
            <strong>Google</strong>, to sign you in and read the details listed here.
          </li>
          <li>
            <strong>Senders&rsquo; websites</strong>, to show their logos. Your computer asks each site directly, so
            that site can see your internet address, but not who you are. Possible spam is skipped.
          </li>
          <li>
            <strong>Senders you leave</strong>, only after you confirm. They can see your internet address and which
            subscription you&rsquo;re leaving.
          </li>
          <li>Pages you open yourself follow their own privacy policies.</li>
          <li>Nobody else. There are no analytics or ads.</li>
        </Section>

        <Section title="How to remove everything">
          <li>
            Open the menu on your photo and press Disconnect. This deletes the connection and your results, and asks
            Google to remove its access.
          </li>
          <li>If you clear your cookies instead, your results are deleted the next time you open the app.</li>
          <li>
            If Google signs you out by itself, your results stay so you can carry on. To delete them, connect again and
            press Disconnect.
          </li>
          <li>
            You can check which apps have access in{" "}
            <ExternalLink href={CONNECTIONS_URL}>your Google Account</ExternalLink>.
          </li>
        </Section>
      </div>
    </div>
  );
}
