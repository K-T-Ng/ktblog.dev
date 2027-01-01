import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const search = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search.value),
}));

import { CommentTarget } from "./comment-target";

// jsdom has no layout and leaves this out.
const scrollIntoView = vi.fn();

const targets = () =>
  [...document.querySelectorAll("[data-target]")].map((e) => e.id);

describe("CommentTarget", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = scrollIntoView;
    scrollIntoView.mockReset();
    search.value = "";
    document.body.innerHTML =
      '<div id="comment-1"></div><div id="comment-25"></div><div id="other"></div>';
  });

  afterEach(() => {
    document.body.innerHTML = "";
    window.location.hash = "";
  });

  it("scrolls to and highlights the comment of the address", () => {
    window.location.hash = "#comment-25";

    render(<CommentTarget />);

    expect(scrollIntoView.mock.contexts).toEqual([
      document.getElementById("comment-25"),
    ]);
    expect(targets()).toEqual(["comment-25"]);
  });

  it("follows a later link to another comment", () => {
    window.location.hash = "#comment-25";
    const { rerender } = render(<CommentTarget />);

    window.location.hash = "#comment-1";
    search.value = "through=1";
    rerender(<CommentTarget />);

    expect(targets()).toEqual(["comment-1"]);
  });

  it("follows a changed hash", () => {
    render(<CommentTarget />);

    act(() => {
      window.location.hash = "#comment-1";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });

    expect(targets()).toEqual(["comment-1"]);
  });

  it.each(["", "#other", "#comment-99"])(
    "leaves the page alone for the hash %j",
    (hash) => {
      window.location.hash = hash;

      render(<CommentTarget />);

      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(targets()).toEqual([]);
    },
  );
});
