import { Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarkdownEditor } from "./markdown-editor";

const writeText = vi.fn<(text: string) => Promise<void>>();

function setUp(props: Partial<Parameters<typeof MarkdownEditor>[0]> = {}) {
  const all = {
    label: "Body",
    value: "one\ntwo",
    readOnly: false,
    maxLength: 20,
    onChange: vi.fn(),
    ...props,
  };
  const view = render(<MarkdownEditor {...all} />);
  const box = screen.getByRole("textbox", { name: "Body" });
  const editor = EditorView.findFromDOM(box)!;
  return {
    box,
    editor,
    onChange: all.onChange,
    text: () => editor.state.doc.toString(),
    type: (insert: string) =>
      act(() =>
        editor.dispatch({
          changes: { from: editor.state.doc.length, insert },
          annotations: Transaction.userEvent.of("input.type"),
        }),
      ),
    rerender: (next: Partial<typeof all>) =>
      view.rerender(<MarkdownEditor {...all} {...next} />),
  };
}

const copyButton = () => screen.getByRole("button");
const press = () => act(async () => void fireEvent.click(copyButton()));

beforeEach(() => {
  writeText.mockReset();
  writeText.mockResolvedValue();
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
});
afterEach(() => vi.useRealTimers());

describe("MarkdownEditor", () => {
  it("shows the text and reports what is typed", () => {
    const { text, type, onChange } = setUp();
    expect(text()).toBe("one\ntwo");

    type("!");

    expect(onChange).toHaveBeenLastCalledWith("one\ntwo!");
  });

  it("takes a new value without reporting it as typed", () => {
    const { text, rerender, onChange } = setUp();

    rerender({ value: "stored elsewhere" });

    expect(text()).toBe("stored elsewhere");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("refuses text beyond the longest the API stores", () => {
    const { text, type, onChange } = setUp({ value: "a".repeat(19) });

    type("bc");

    expect(text()).toBe("a".repeat(19));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("can be read but not typed in while read-only", () => {
    const { box, editor, rerender } = setUp({ readOnly: true });
    expect(box.getAttribute("aria-readonly")).toBe("true");
    expect(editor.state.readOnly).toBe(true);

    rerender({ readOnly: false });

    expect(box.getAttribute("aria-readonly")).toBe("false");
    expect(editor.state.readOnly).toBe(false);
  });

  it.each([false, true])(
    "copies the whole text, saved or not (read-only: %s)",
    async (readOnly) => {
      vi.useFakeTimers();
      setUp({ readOnly, value: "unsaved\nwords" });

      await press();

      expect(writeText).toHaveBeenCalledWith("unsaved\nwords");
      expect(copyButton().textContent).toBe("copied ✓");
      await act(() => vi.advanceTimersByTimeAsync(1200));
      expect(copyButton().textContent).toBe("copy");
    },
  );

  it("says in an alert that the text could not be copied, until it can", async () => {
    vi.useFakeTimers();
    writeText.mockRejectedValueOnce(new Error("denied"));
    setUp();

    await press();
    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(screen.getByRole("alert").textContent).toBe("copy failed");
    expect(copyButton().textContent).toBe("copy");

    await press();

    expect(screen.queryByRole("alert")).toBeNull();
    expect(copyButton().textContent).toBe("copied ✓");
  });
});
