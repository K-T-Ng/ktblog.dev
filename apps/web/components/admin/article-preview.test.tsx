import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useFakeRequestTimeouts } from "@/test-utils/fake-request-timeouts";
import { ArticlePreview } from "./article-preview";

const rendered = (html: string, diagramErrors: unknown[] = []) =>
  Response.json({ html, diagramErrors });

const requests: { markdown: string; signal: AbortSignal }[] = [];
const fetchPreview = vi.fn<(markdown: string) => Promise<Response>>();

const pass = (ms = 400) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  useFakeRequestTimeouts();
  requests.length = 0;
  fetchPreview.mockReset();
  fetchPreview.mockImplementation(async (markdown) =>
    rendered(`<p>${markdown}</p>`),
  );
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    expect([url, init.method]).toEqual(["/admin/preview", "POST"]);
    const { markdown } = JSON.parse(String(init.body));
    requests.push({ markdown, signal: init.signal! });
    return fetchPreview(markdown);
  });
});
afterEach(() => vi.useRealTimers());

describe("ArticlePreview", () => {
  it("renders 400 ms after typing stops", async () => {
    const view = render(<ArticlePreview markdown="Hel" />);
    await pass(300);
    view.rerender(<ArticlePreview markdown="Hello" />);
    await pass(399);
    expect(requests).toEqual([]);

    await pass(1);

    expect(requests.map(({ markdown }) => markdown)).toEqual(["Hello"]);
    expect(screen.getByText("Hello").tagName).toBe("P");
  });

  it("cancels an outdated request and ignores its answer", async () => {
    let answerFirst: (response: Response) => void = () => {};
    fetchPreview.mockImplementationOnce(
      () => new Promise((resolve) => (answerFirst = resolve)),
    );
    const view = render(<ArticlePreview markdown="old" />);
    await pass();
    view.rerender(<ArticlePreview markdown="new" />);
    expect(requests[0].signal.aborted).toBe(true);
    await pass();

    await act(async () => answerFirst(rendered("<p>old</p>")));

    expect(screen.getByText("new")).toBeDefined();
    expect(screen.queryByText("old")).toBeNull();
  });

  it("gives up a request that is never answered", async () => {
    vi.stubGlobal(
      "fetch",
      (_: string, { signal }: RequestInit) =>
        new Promise<Response>((_, reject) => {
          signal!.addEventListener("abort", () => reject(signal!.reason));
        }),
    );
    render(<ArticlePreview markdown="words" />);
    await pass();

    await pass(15_000);

    expect(screen.getByRole("alert").textContent).toBe(
      "Could not update the preview.",
    );
  });

  it("asks for nothing while there is no text", async () => {
    const view = render(<ArticlePreview markdown="words" />);
    await pass();

    view.rerender(<ArticlePreview markdown="  " />);
    await pass();

    expect(requests).toHaveLength(1);
    expect(screen.queryByText("words")).toBeNull();
    expect(
      screen.getByText("The preview appears here while you type."),
    ).toBeDefined();
  });

  it.each([
    [
      [{ line: 12, message: "Parse error" }],
      "1 diagram cannot be drawn",
      "Line 12: Parse error",
    ],
    [
      [
        { line: 3, message: "Empty" },
        { line: 9, message: "Parse error" },
      ],
      "2 diagrams cannot be drawn",
      "Line 3: EmptyLine 9: Parse error",
    ],
  ])("lists diagram errors", async (errors, title, lines) => {
    fetchPreview.mockResolvedValue(rendered("<p>x</p>", errors));
    render(<ArticlePreview markdown="x" />);

    await pass();

    expect(screen.getByText(title)).toBeDefined();
    expect(screen.getByRole("list").textContent).toBe(lines);
  });

  it.each([
    [401, "Sign in again to update the preview."],
    [500, "Could not update the preview."],
    [503, "The preview is unavailable right now."],
    [0, "Could not update the preview."],
  ])(
    "keeps the last preview and says so when it cannot update (%s)",
    async (status, message) => {
      const view = render(<ArticlePreview markdown="first" />);
      await pass();
      fetchPreview.mockImplementationOnce(async () => {
        if (status === 0) throw new TypeError("offline");
        return new Response(null, { status });
      });

      view.rerender(<ArticlePreview markdown="second" />);
      await pass();

      expect(screen.getByRole("alert").textContent).toBe(message);
      expect(screen.getByText("first")).toBeDefined();

      view.rerender(<ArticlePreview markdown="third" />);
      await pass();

      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByText("third")).toBeDefined();
    },
  );
});
