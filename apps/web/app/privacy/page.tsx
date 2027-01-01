import type { Metadata } from "next";
import { DateLabel } from "@/components/date-label";

const INTRO = "What this site knows about you, in plain words.";
// The release date of the current text; change it together with the text.
const LAST_CHANGED = "2027-01-01";
const CONTACT = "ktng@gmail.com";

export const metadata: Metadata = {
  title: "Privacy",
  description: INTRO,
  openGraph: { title: "Privacy", description: INTRO },
};

export default function PrivacyPage() {
  return (
    <section className="max-w-3xl">
      <p className="text-muted-foreground font-mono text-sm">~/privacy</p>
      <h1 className="font-heading text-4xl font-extrabold tracking-tight sm:text-5xl">
        Privacy
      </h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Last changed <DateLabel isoDate={LAST_CHANGED} />
      </p>
      {/* data-approved: the test compares these blocks with the approved text. */}
      <div data-approved className="prose dark:prose-invert mt-6 max-w-[70ch]">
        <p>{INTRO}</p>
        <h2>If you only read</h2>
        <p>
          You need no account, and there is no tracking and no advertising. Like
          every website, the servers in between see your IP address. Profile
          pictures of commenters load from GitHub or Google, which see your IP
          address too.
        </p>
        <h2>If you sign in</h2>
        <p>
          The site stores your name, the address of your profile picture, your
          user id at GitHub or Google, and when you first and last signed in. It
          never receives your email address or password. It also stores your
          comments and likes. Your name, picture and comments are public. Likes
          are shown only as a number.
        </p>
        <h2>Cookies</h2>
        <p>
          <code>SESSION</code> keeps you signed in. <code>XSRF-TOKEN</code>{" "}
          protects what you send. Nothing else.
        </p>
        <h2>Who else is involved</h2>
        <p>
          Hetzner runs the server. Cloudflare delivers the site and keeps
          encrypted backups. Grafana Cloud receives technical logs with an
          internal user number, without names or comment texts. Discord tells me
          that there is a new comment, without your name or text.
        </p>
        <h2>Deleting</h2>
        <p>
          You can delete single comments, or your account with everything in it,
          at any time. Encrypted backups keep deleted data for up to 12 months.
          If you were banned, your GitHub or Google user id stays on the ban
          list.
        </p>
        <h2>Contact</h2>
        <p>
          For questions, or for a copy of your data:{" "}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
        </p>
      </div>
    </section>
  );
}
