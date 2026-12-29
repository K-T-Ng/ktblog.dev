import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import GlobalError from "./global-error";

describe("GlobalError", () => {
  it("renders its own document with an alert and a retry button", () => {
    const html = renderToStaticMarkup(<GlobalError retry={() => {}} />);

    expect(html).toContain("<html");
    expect(html).toContain("<body");
    expect(html).toContain('role="alert"');
    expect(html).toContain("Try again");
    expect(html).toContain('href="/"');
  });

  it('retries when "Try again" is clicked', () => {
    const retry = vi.fn();
    // It renders <html>, so it mounts on the document itself.
    render(<GlobalError retry={retry} />, { container: document });

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(retry).toHaveBeenCalledTimes(1);
  });
});
