import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArticleBody } from "./article-body";

const writeText = vi.fn<(text: string) => Promise<void>>();
const html =
  '<figure class="code-window"><div class="window-bar"><button type="button" data-copy="">copy</button></div><pre><code>val x = 1\n</code></pre></figure>';

const copyButton = () => screen.getByRole("button");
const press = () => act(async () => void fireEvent.click(copyButton()));
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  writeText.mockReset();
  writeText.mockResolvedValue();
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
});
afterEach(() => vi.useRealTimers());

describe("ArticleBody", () => {
  it("renders the article html inside the prose container", () => {
    const markup = renderToStaticMarkup(<ArticleBody html="<p>Hello</p>" />);

    expect(markup).toContain("<p>Hello</p>");
    expect(markup).toContain("prose");
  });

  it("copies the code of a block and says so for a moment", async () => {
    render(<ArticleBody html={html} />);

    await press();

    expect(writeText).toHaveBeenCalledWith("val x = 1");
    expect(copyButton().textContent).toBe("copied ✓");
    await wait(1200);
    expect(copyButton().textContent).toBe("copy");
  });

  it("says in an alert that the code could not be copied, until it can", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    render(<ArticleBody html={html} />);

    await press();
    await press();
    await wait(5000);

    expect(screen.getByRole("alert").textContent).toBe("copy failed");
    // Before the button, which sits at the end of the bar and so stays put.
    expect(screen.getByRole("alert").nextElementSibling).toBe(copyButton());
    expect(copyButton().textContent).toBe("copy");

    writeText.mockResolvedValue();
    await press();

    expect(screen.queryByRole("alert")).toBeNull();
    expect(copyButton().textContent).toBe("copied ✓");
  });
});
