import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Heading } from "@/components/app/heading";
import { PageContents } from "@/components/app/page-contents";
import { ScrollArea } from "@/components/app/scroll-area";
import { CONNECTIONS_URL, ExternalLink } from "@/components/app/site-chrome";
import { CONTACT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = { title: "Privacy" };

/** Change this whenever the policy changes. */
const UPDATED = "December 24, 2026";

const SECTIONS = [
  { id: "reads", label: "What it reads", title: "What information does the app read?" },
  { id: "use", label: "How it’s used", title: "How is your information used?" },
  { id: "shared", label: "Who it’s shared with", title: "Who is your information shared with?" },
  { id: "cookies", label: "Cookies", title: "Does the app use cookies or trackers?" },
  { id: "google", label: "Google sign-in", title: "How does signing in with Google work?" },
  { id: "transfers", label: "Other countries", title: "Is your information sent to other countries?" },
  { id: "saved", label: "What is saved", title: "What is saved, and for how long?" },
  { id: "children", label: "Children", title: "Does the app collect information from children?" },
  { id: "rights", label: "Your rights", title: "What are your privacy rights?" },
  { id: "tracking", label: "Do Not Track", title: "What about Do Not Track?" },
  { id: "updates", label: "Changes", title: "Will this notice change?" },
  { id: "remove", label: "Copy or delete", title: "How can you get a copy, or delete everything?" },
  { id: "faq", label: "Common questions", title: "Common questions" },
  { id: "contact", label: "Contact", title: "How can you contact us?" },
] as const;

/** The list at the side, with short names. */
const CONTENTS = [
  { id: "summary", title: "Key points" },
  ...SECTIONS.map(({ id, label }) => ({ id, title: label })),
];

type SectionId = (typeof SECTIONS)[number]["id"];

const KEY_POINTS: { question: string; answer: string; id: SectionId; more: string }[] = [
  {
    question: "What does the app read?",
    answer: "Details of your emails, such as the sender, subject and date. Never the text or attachments.",
    id: "reads",
    more: "what it reads",
  },
  {
    question: "Do we receive any of it?",
    answer: "No. The app runs on your computer, and we have no server.",
    id: "use",
    more: "how it’s used",
  },
  {
    question: "Who else sees something?",
    answer: "Google, the websites of senders whose logos are shown, and the senders you choose to leave.",
    id: "shared",
    more: "who it’s shared with",
  },
  {
    question: "Are there ads or trackers?",
    answer: "No.",
    id: "cookies",
    more: "cookies",
  },
  {
    question: "Can you delete everything?",
    answer: "Yes, at any time. You can also download a copy.",
    id: "remove",
    more: "copying and deleting",
  },
];

const SAVED: { what: string; about: ReactNode; ends: string }[] = [
  {
    what: "Google connection",
    about: "In an encrypted cookie that page scripts can’t read.",
    ends: "Disconnect, clear your cookies, or after a year",
  },
  {
    what: "Your results",
    about: "In this browser: the email details the app read, your choices, and the senders you’ve left.",
    ends: "Disconnect",
  },
  {
    what: "Totals and settings",
    about: "Such as how many senders you left, and whether sounds or notifications are on. No names or addresses.",
    ends: "Clear this site’s data in your browser",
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
    sees: "That this app is reading your email details",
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
    question: "Can I get a copy of my data?",
    answer:
      "Yes. Press “Download my data” in the menu on your photo. You get a spreadsheet of your senders, your choices and your unsubscribe requests. It’s made on this computer and isn’t sent anywhere.",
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

const BLOCK = "scroll-mt-19 panes:scroll-mt-3 space-y-4 rounded-lg bg-card p-4 text-card-foreground sm:p-5";
const LINK = "font-semibold underline underline-offset-4";

function Jump({ to, children }: { to: SectionId; children: ReactNode }) {
  return (
    <a href={`#${to}`} className={LINK}>
      {children}
    </a>
  );
}

function Section({ id, short, children }: { id: SectionId; short?: string; children?: ReactNode }) {
  const at = SECTIONS.findIndex((section) => section.id === id);
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={BLOCK}>
      <h2 id={`${id}-title`} className="display text-xl">
        {at + 1}. {SECTIONS[at].title}
      </h2>
      {short && (
        <p>
          <strong>In short:</strong> <em>{short}</em>
        </p>
      )}
      {children}
    </section>
  );
}

function List({ children }: { children: ReactNode }) {
  return <ul className="list-[square] space-y-2 pl-5">{children}</ul>;
}

export default function PrivacyPage() {
  return (
    <div className="flex w-full flex-1 flex-col panes:min-h-0">
      <Heading>Privacy notice</Heading>
      <p className="-mt-4 mb-6 text-sm">Runs on your computer. No server, ads or trackers.</p>

      <div className="grid gap-4 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-7 panes:min-h-0 panes:flex-1 panes:grid-rows-[minmax(0,1fr)]">
        <PageContents sections={CONTENTS} />

        <ScrollArea name="privacy" smooth className="panes:[--before:0.75rem]">
          <article className="min-w-0 space-y-4 leading-relaxed">
            <section id="summary" aria-labelledby="summary-title" className={BLOCK}>
              <p className="text-sm font-semibold text-muted-foreground">Last updated {UPDATED}</p>
              <p>
                This notice explains what Bulk Unsubscribe (“the app”) does with your information when you use it. “We” means
                the people who make the app. If you don’t agree with it, please don’t use the app.
              </p>
              <h2 id="summary-title" className="display pt-2 text-xl">
                Summary of key points
              </h2>
              {KEY_POINTS.map(({ question, answer, id, more }) => (
                <p key={id}>
                  <strong>{question}</strong> {answer} Learn more about <Jump to={id}>{more}</Jump>.
                </p>
              ))}
            </section>

            <Section id="reads" short="Details of your emails, once you connect Gmail. Never the text or attachments.">
              <h3 className="font-semibold">Information you let the app read</h3>
              <List>
                <li>The sender, subject, date and mailing list of each email it checks</li>
                <li>The sender’s unsubscribe details</li>
                <li>Labels, such as unread or starred</li>
                <li>Your email address, and your Google name and photo</li>
              </List>
              <p>
                It checks Promotions, Updates, Forums and Social. If you choose to, it also checks your main inbox and who
                your latest 500 sent emails went to.
              </p>
              <h3 className="font-semibold">What the app can’t do</h3>
              <List>
                <li>Open the text of an email, or its attachments</li>
                <li>Send, change or delete your emails</li>
                <li>See your Google password</li>
              </List>
              <h3 className="font-semibold">Sensitive information</h3>
              <p>
                Sender names and subjects can hint at private things, such as your bank or your health. We never receive them.
              </p>
              <h3 className="font-semibold">Information collected automatically</h3>
              <p>None. We don’t collect your internet address, your device details or how you use the app.</p>
            </Section>

            <Section id="use" short="Only to help you unsubscribe, and only on your computer.">
              <p>The app uses your information to:</p>
              <List>
                <li>List who emails you, and how often</li>
                <li>Suggest who to leave and who to keep, using simple rules</li>
                <li>Show senders’ logos</li>
                <li>Ask a sender to stop, after you confirm</li>
                <li>Check whether they stopped</li>
              </List>
              <p>It isn’t used for ads, sold, or used to train AI.</p>
            </Section>

            <Section id="shared" short="Only the three below, and only what each one needs.">
              <List>
                {TALKS_TO.map(({ who, when, sees }) => (
                  <li key={who}>
                    <strong>{who}.</strong> {when}. What they see: {sees.charAt(0).toLowerCase() + sees.slice(1)}.
                  </li>
                ))}
              </List>
              <p>
                We have no advertisers, business partners or other companies to share it with. Pages you open yourself follow
                their own privacy policies.
              </p>
            </Section>

            <Section id="cookies" short="Two cookies, both for connecting to Google. No trackers.">
              <List>
                <li>
                  <strong>Google connection.</strong> Keeps you connected, for up to a year.
                </li>
                <li>
                  <strong>Signing in.</strong> Used while you’re on Google’s sign-in page, for up to 10 minutes.
                </li>
              </List>
              <p>
                Both are encrypted, and page scripts can’t read them. Your results and settings are kept in your browser’s
                own storage. See <Jump to="saved">what is saved</Jump>.
              </p>
            </Section>

            <Section id="google" short="You sign in on Google’s own page, and choose what to allow.">
              <p>
                Google then gives the app your name, email address and photo, and lets it read the email details above. The
                Gmail permission is called <code className="font-mono text-sm break-all">gmail.metadata</code>. You can take it
                back at any time in <ExternalLink href={CONNECTIONS_URL}>your Google Account</ExternalLink>. What Google does
                with your account is covered by Google’s own privacy policy.
              </p>
            </Section>

            <Section id="transfers" short="Not by us. We have no servers in any country.">
              <p>
                Google, and the senders whose websites the app contacts, may be in other countries. They follow their own
                privacy policies.
              </p>
            </Section>

            <Section id="saved" short="It all stays on this computer until you remove it or it runs out.">
              <List>
                {SAVED.map(({ what, about, ends }) => (
                  <li key={what}>
                    <strong>{what}.</strong> {about} <span className="block">How it’s removed: {ends}.</span>
                  </li>
                ))}
              </List>
            </Section>

            <Section id="children" short="No. We don’t collect information from anyone, of any age." />

            <Section id="rights" short="You’re in control, because your information is on your computer.">
              <p>
                Depending on where you live, the law may let you see, correct, move or delete your information, or change your
                mind about sharing it. We hold none of it, so you can do this yourself:
              </p>
              <List>
                <li>
                  <strong>See or move it.</strong> <Jump to="remove">Download a copy</Jump>.
                </li>
                <li>
                  <strong>Delete it, or change your mind.</strong> <Jump to="remove">Disconnect</Jump>.
                </li>
                <li>
                  <strong>Correct it.</strong> The details come from your Gmail, so scan again after they change.
                </li>
              </List>
              <p>For information that Google or a sender holds, ask them.</p>
            </Section>

            <Section id="tracking" short="The app never tracks you, whether that browser setting is on or off." />

            <Section id="updates" short="Yes, if what the app does changes.">
              <p>The date at the top shows when it last changed.</p>
            </Section>

            <Section id="remove" short="Use the menu on your photo. You don’t need to ask us.">
              <ol className="list-decimal space-y-2 pl-5">
                <li>
                  <strong>Download my data</strong> saves a spreadsheet of your senders, choices and unsubscribe requests.
                </li>
                <li>
                  <strong>Disconnect</strong> deletes the connection and your results, and asks Google to remove the app’s
                  access.
                </li>
                <li>
                  <strong>Clear this site’s data</strong> in your browser’s settings to remove the last totals and settings.
                  They hold no names or addresses.
                </li>
                <li>
                  <strong>Check with Google.</strong> See which apps still have access in{" "}
                  <ExternalLink href={CONNECTIONS_URL}>your Google Account</ExternalLink>.
                </li>
              </ol>
            </Section>

            <Section id="faq">
              <dl className="space-y-4">
                {QUESTIONS.map(({ question, answer }) => (
                  <div key={question}>
                    <dt className="font-semibold">{question}</dt>
                    <dd>{answer}</dd>
                  </div>
                ))}
              </dl>
            </Section>

            <Section id="contact">
              {CONTACT_EMAIL ? (
                <p>
                  Write to{" "}
                  <a href={`mailto:${CONTACT_EMAIL}?subject=Bulk%20Unsubscribe`} className={`${LINK} break-all`}>
                    {CONTACT_EMAIL}
                  </a>
                  . Never send your Google client secret.
                </p>
              ) : (
                <p>A contact address hasn’t been added yet.</p>
              )}
              <p>
                If a sender won’t stop, only they can take you off their list. See who is still emailing under{" "}
                <Link href="/unsubscribed" className={LINK}>
                  Unsubscribed
                </Link>
                .
              </p>
            </Section>
          </article>
        </ScrollArea>
      </div>
    </div>
  );
}
