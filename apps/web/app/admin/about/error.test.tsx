// @vitest-environment jsdom
import "@/vitest.setup";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import AdminAboutError from "./error";

describe("AdminAboutError", () => {
  it("announces the failure and retries on request", async () => {
    const retry = vi.fn();
    render(<AdminAboutError retry={retry} />);

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("heading").textContent).toBe(
      "The About page could not be loaded",
    );
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Try again" }));

    expect(retry).toHaveBeenCalledOnce();
  });
});
