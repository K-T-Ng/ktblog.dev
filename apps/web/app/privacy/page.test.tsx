// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PrivacyPage, { metadata } from "./page";

// The text the owner approved on 2027-01-01 (reader interaction spec, §8.5).
const APPROVED_TEXT = [
  "What this site knows about you, in plain words.",
  "If you only read",
  "You need no account, and there is no tracking and no advertising. Like every website, the servers in between see your IP address. Profile pictures of commenters load from GitHub or Google, which see your IP address too.",
  "If you sign in",
  "The site stores your name, the address of your profile picture, your user id at GitHub or Google, and when you first and last signed in. It never receives your email address or password. It also stores your comments and likes. Your name, picture and comments are public. Likes are shown only as a number.",
  "Cookies",
  "SESSION keeps you signed in. XSRF-TOKEN protects what you send. Nothing else.",
  "Who else is involved",
  "Hetzner runs the server. Cloudflare delivers the site and keeps encrypted backups. Grafana Cloud receives technical logs with an internal user number, without names or comment texts. Discord tells me that there is a new comment, without your name or text.",
  "Deleting",
  "You can delete single comments, or your account with everything in it, at any time. Encrypted backups keep deleted data for up to 12 months. If you were banned, your GitHub or Google user id stays on the ban list.",
  "Contact",
  "For questions, or for a copy of your data: ktng@gmail.com",
];

function render() {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(<PrivacyPage />);
  return container;
}

describe("PrivacyPage", () => {
  it("shows the approved text under the title", () => {
    const page = render();

    expect(page.querySelector("h1")?.textContent).toBe("Privacy");
    const blocks = [...page.querySelectorAll("[data-approved] > *")];
    expect(blocks.map((block) => block.textContent)).toEqual(APPROVED_TEXT);
  });

  it("shows when the text last changed", () => {
    const page = render();

    expect(page.textContent).toContain("Last changed 2027-01-01");
    expect(page.querySelector("time")?.dateTime).toBe("2027-01-01");
  });

  it("marks the cookie names as code", () => {
    const names = [...render().querySelectorAll("code")];

    expect(names.map((name) => name.textContent)).toEqual([
      "SESSION",
      "XSRF-TOKEN",
    ]);
  });

  it("makes the contact address clickable", () => {
    expect(
      render().querySelector('a[href="mailto:ktng@gmail.com"]'),
    ).not.toBeNull();
  });

  it("sets its metadata", () => {
    expect(metadata.title).toBe("Privacy");
    expect(metadata.description).toBe(
      "What this site knows about you, in plain words.",
    );
  });
});
