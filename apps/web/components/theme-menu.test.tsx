import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "next-themes";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ThemeMenu } from "./theme-menu";

beforeEach(() => {
  // next-themes renders an inline <script> that React 19 warns about when the
  // provider is rendered on the client only (it is server-rendered in the app).
  // Everything else still fails the test.
  const strict = console.error;
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes("Encountered a script tag")) return;
    strict(...args);
  });
  localStorage.clear();
  document.documentElement.className = "";
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches: false,
        media: query,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList,
  );
});

async function choose(name: string) {
  const user = userEvent.setup();
  render(
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <ThemeMenu />
    </ThemeProvider>,
  );
  await user.click(screen.getByRole("button", { name: "Theme" }));
  await user.click(await screen.findByRole("menuitemradio", { name }));
}

describe("ThemeMenu", () => {
  it("applies Dark and keeps the choice", async () => {
    await choose("Dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("theme")).toBe("dark");
  });

  it("applies Light and keeps the choice", async () => {
    await choose("Light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("theme")).toBe("light");
  });

  it("keeps System", async () => {
    await choose("System");
    expect(localStorage.getItem("theme")).toBe("system");
  });
});
