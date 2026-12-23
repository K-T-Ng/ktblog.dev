import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "next-themes";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { allowConsole } from "@/test-utils/console-guard";

import { ThemeMenu } from "./theme-menu";

function stubSystemTheme(prefersDark: boolean) {
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches: prefersDark,
        media: query,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList,
  );
}

beforeEach(() => {
  // next-themes renders an inline <script> that React 19 warns about when the
  // provider is rendered on the client only (it is server-rendered in the app).
  allowConsole(/Encountered a script tag/);
  localStorage.clear();
  document.documentElement.className = "";
  document.documentElement.removeAttribute("style");
});

async function startWith(stored: "light" | "dark", prefersDark = false) {
  localStorage.setItem("theme", stored);
  stubSystemTheme(prefersDark);
  render(
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <ThemeMenu />
    </ThemeProvider>,
  );
  return userEvent.setup();
}

async function choose(actor: ReturnType<typeof userEvent.setup>, name: string) {
  await actor.click(screen.getByRole("button", { name: "Theme" }));
  await actor.click(await screen.findByRole("menuitemradio", { name }));
}

const isDark = () => document.documentElement.classList.contains("dark");

describe("ThemeMenu", () => {
  it("switches from Light to Dark and keeps the choice", async () => {
    const actor = await startWith("light");
    expect(isDark()).toBe(false);

    await choose(actor, "Dark");

    expect(isDark()).toBe(true);
    expect(localStorage.getItem("theme")).toBe("dark");
  });

  it("switches from Dark to Light and keeps the choice", async () => {
    const actor = await startWith("dark");
    expect(isDark()).toBe(true);

    await choose(actor, "Light");

    expect(isDark()).toBe(false);
    expect(localStorage.getItem("theme")).toBe("light");
  });

  it("switches from Light to System, follows a dark OS and keeps the choice", async () => {
    const actor = await startWith("light", true);
    expect(isDark()).toBe(false);

    await choose(actor, "System");

    expect(isDark()).toBe(true);
    expect(localStorage.getItem("theme")).toBe("system");
  });
});
