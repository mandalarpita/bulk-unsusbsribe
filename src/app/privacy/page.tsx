import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Heading } from "@/components/app/heading";
import { PageContents } from "@/components/app/page-contents";
import { CONNECTIONS_URL, ExternalLink } from "@/components/app/site-chrome";
import { CONTACT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = { title: "Privacy" };

/** Change this whenever the policy changes. */
const UPDATED = "December 23, 2026";

const SECTIONS = [
  { id: "reads", title: "What it reads" },
  { id: "saved", title: "What is saved" },
  { id: "shared", title: "Who it talks to" },
  { id: "remove", title: "Remove everything" },
  { id: "faq", title: "FAQ" },
  { id: "contact", title: "Contact" },
] as const;

const SAVED: { what: string; about: ReactNode; ends: string }[] = [
  {
    what: "Google connection",
    about: "In an encrypted cookie that page scripts can’t read.",
    ends: "Disconnect, clear your cookies, or after a year",
  },
  {
    what: "Your results",
    about: "In this browser: the email details above, your choices, and the senders you’ve left.",
    ends: "Disconnect",
  },
  {
    what: "Totals and settings",
    about: "Such as how many senders you left, and whether sounds or notifications are on. No names or addresses.",
    ends: "“Clear my stats” for totals; clear this site’s browser data for settings",
  },
  {
    what: "Sender logos",
    about: "In your browser’s cache.",
    ends: "Clear your browser’s cache, or after about 30 days",
  },
  {
    what: "Google client ID and secret",
    about: (
      <>
        Only if you made your own key. In a private file on this computer.
      </>
    ),
    ends: "Delete .bulk-unsubscribe in your home folder, or .env.local in a copy of the code",
  },
];

const TALKS_TO: { who: string; when: string; sees: string }[] = [
  {
    who: "Google",
    when: "When you connect and scan",
    sees: "That this app is reading the details listed above",
  },
  {
    who: "Senders’ websites",
    when: "To show their logos. Possible spam is skipped",
    sees: "Your internet address, but not who you are",
  },
  {
    who: "Senders you leave",
    when: "Only after you confirm",
    sees: "Your internet address, and which subscription you’re leaving",
  },
];

const QUESTIONS: { question: string; answer: ReactNode }[] = [
  {
    question: "Can the app read my emails?",
    answer: "No. It sees details such as the sender, subject and date. Its permission can’t open the text or attachments.",
  },
  {
    question: "Can it delete or send emails from my account?",
    answer:
      "No. It can only look at email details. Unsubscribing asks the sender to stop, and the emails you already have stay where they are.",
  },
  {
    question: "Why does Google say the app isn’t verified?",
    answer:
      "Because Google hasn’t reviewed the key it uses. If you made your own key, check that the project name is yours before you continue.",
  },
  {
    question: "Do you sell or share my data?",
    answer: "No. We never receive it, so there’s nothing to sell or share.",
  },
  {
    question: "Does it use AI?",
    answer: "No. Suggestions come from simple rules that run on your computer.",
  },
  {
    question: "Can other people who use this computer see my results?",
    answer: "Yes, if they use the same browser profile. Press Disconnect when you’re done on a shared computer.",
  },
  {
    question: "Does it check my mail while it’s closed?",
    answer: "No. It only works while it’s open in your browser.",
  },
  {
    question: "What if Google signs me out?",
    answer:
      "Your results stay, so you can carry on when you connect again. To delete them, connect again and press Disconnect.",
  },
];

function Code({ children }: { children: ReactNode }) {
  return <code className="font-mono text-sm break-all">{children}</code>;
}

function Section({ id, children }: { id: (typeof SECTIONS)[number]["id"]; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-22 overflow-hidden rounded-lg bg-card text-card-foreground"
    >
      <h2 id={`${id}-title`} className="display px-5 pt-6 pb-4 text-4xl sm:px-7">
        {SECTIONS.find((section) => section.id === id)?.title}
      </h2>
      {children}
    </section>
  );
}

function Access({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="text-lg font-bold">{title}</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-5">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-muted-foreground">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function ContactRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li>
      <h3 className="text-lg font-bold">{title}</h3>
      {children}
    </li>
  );
}

export default function PrivacyPage() {
  return (
    <div className="w-full">
      <Heading>Privacy</Heading>
      <p className="max-w-3xl text-xl font-medium">
        This app runs on your computer. We have no server, so we never receive your emails, senders or address. There are
        no ads or trackers.
      </p>
      <p className="mt-3 mb-8">Last updated {UPDATED}</p>

      <div className="grid gap-5 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
        <PageContents sections={SECTIONS} />

        <div className="min-w-0 space-y-5">
          <Section id="reads">
            <div className="grid gap-4 px-5 sm:px-7 md:grid-cols-2">
              <Access
                title="It can see"
                items={[
                  "Sender, subject, date and mailing list",
                  "Unsubscribe details",
                  "Labels, such as unread or starred",
                  "Your email address, Google name and photo",
                ]}
              />
              <Access
                title="It can’t"
                items={[
                  "Open the text of an email",
                  "Open attachments",
                  "Send, change or delete your emails",
                  "See your Google password",
                ]}
              />
            </div>
            <p className="max-w-4xl px-5 pt-5 pb-6 leading-relaxed sm:px-7">
              It checks Promotions, Updates, Forums and Social. If you choose to, it also checks your main inbox and who
              your latest 500 sent emails went to. The Gmail permission is called <Code>gmail.metadata</Code>.
            </p>
          </Section>

          <Section id="saved">
            <p className="px-5 pb-5 sm:px-7">All of it stays on this computer.</p>
            <ul>
              {SAVED.map(({ what, about, ends }) => (
                <li key={what} className="grid gap-x-8 gap-y-2 border-t px-5 py-4 sm:px-7 md:grid-cols-[3fr_2fr]">
                  <div>
                    <h3 className="text-lg font-bold">{what}</h3>
                    <p>{about}</p>
                  </div>
                  <dl>
                    <Fact name="How it’s removed">{ends}</Fact>
                  </dl>
                </li>
              ))}
            </ul>
          </Section>

          <Section id="shared">
            <ul className="grid gap-4 px-5 sm:px-7 md:grid-cols-3">
              {TALKS_TO.map(({ who, when, sees }) => (
                <li key={who}>
                  <h3 className="text-lg font-bold">{who}</h3>
                  <dl className="mt-2 space-y-2">
                    <Fact name="When">{when}</Fact>
                    <Fact name="What they see">{sees}</Fact>
                  </dl>
                </li>
              ))}
            </ul>
            <p className="px-5 pt-5 pb-6 sm:px-7">
              Nobody else. Pages you open yourself follow their own privacy policies.
            </p>
          </Section>

          <Section id="remove">
            <ol className="grid gap-x-8 gap-y-5 px-5 pb-7 sm:px-7 md:grid-cols-3">
              {[
                {
                  title: "Clear your stats",
                  text: "If you’ve unsubscribed from anything, press “Clear my stats” next to your totals.",
                },
                {
                  title: "Disconnect",
                  text: "It’s in the menu on your photo. This deletes the connection and your results, and asks Google to remove its access.",
                },
                {
                  title: "Check with Google",
                  text: (
                    <>
                      See which apps still have access in{" "}
                      <ExternalLink href={CONNECTIONS_URL}>your Google Account</ExternalLink>.
                    </>
                  ),
                },
              ].map(({ title, text }, i) => (
                <li key={title}>
                  <h3 className="text-lg font-bold">
                    {i + 1}. {title}
                  </h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
          </Section>

          <Section id="faq">
            <dl className="grid gap-x-8 gap-y-6 px-5 pb-7 sm:px-7 md:grid-cols-2">
              {QUESTIONS.map(({ question, answer }) => (
                <div key={question}>
                  <dt className="text-lg font-bold">{question}</dt>
                  <dd className="leading-relaxed">{answer}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="contact">
            <ul className="grid gap-x-8 gap-y-6 px-5 pb-7 sm:px-7 md:grid-cols-3">
              <ContactRow title="Questions about this app">
                {CONTACT_EMAIL ? (
                  <>
                    <p>
                      Never send your Google client secret.
                    </p>
                    <a
                      href={`mailto:${CONTACT_EMAIL}?subject=Bulk%20Unsubscribe`}
                      className="font-semibold break-all underline underline-offset-4"
                    >
                      {CONTACT_EMAIL}
                    </a>
                  </>
                ) : (
                  <p>A contact address hasn&rsquo;t been added yet.</p>
                )}
              </ContactRow>
              <ContactRow title="Your Google data">
                <p>
                  Google holds your emails and account. Manage this app&rsquo;s access in{" "}
                  <ExternalLink href={CONNECTIONS_URL}>your Google Account</ExternalLink>.
                </p>
              </ContactRow>
              <ContactRow title="A sender who won’t stop">
                <p>
                  Only the sender can take you off their list. See who is still emailing under{" "}
                  <Link href="/unsubscribed" className="font-semibold underline underline-offset-4">
                    Unsubscribed
                  </Link>
                  .
                </p>
              </ContactRow>
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}
