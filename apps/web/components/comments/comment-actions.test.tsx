import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { CommentActions } from "./comment-actions";

const actions = () =>
  render(
    <CommentActions
      slug="outbox"
      commentId={7}
      commenterName="Grace"
      name="Ada"
    />,
  );

const reply = () => screen.getByRole("button", { name: "Reply to Grace" });
const box = () => screen.queryByRole<HTMLTextAreaElement>("textbox");

describe("CommentActions", () => {
  beforeEach(() => sessionStorage.clear());

  it("opens a reply box under the comment, ready to type", async () => {
    actions();
    expect(box()).toBeNull();

    await userEvent.click(reply());

    expect(screen.getByRole("textbox", { name: "Your reply" })).toBe(
      document.activeElement,
    );
  });

  it("keeps the box open while its text is emptied", async () => {
    actions();
    await userEvent.click(reply());

    await userEvent.type(box()!, "a");
    await userEvent.clear(box()!);

    expect(box()).toBeTruthy();
  });

  it("discards the text with Cancel", async () => {
    actions();
    await userEvent.click(reply());
    await userEvent.type(box()!, "Never mind");

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(box()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it("opens by itself on an unsent reply, without taking the focus", async () => {
    const first = actions();
    await userEvent.click(reply());
    await userEvent.type(box()!, "Half");
    first.unmount();

    actions();

    expect(box()!.value).toBe("Half");
    expect(document.activeElement).toBe(document.body);
  });

  it.each([
    ["it has just opened", false],
    ["it was restored from a draft", true],
  ])("puts the focus in the open box when %s", async (_, restored) => {
    if (restored) sessionStorage.setItem("comment-draft:outbox:7", "Half");
    actions();
    if (!restored) await userEvent.click(reply());
    (document.activeElement as HTMLElement).blur();

    await userEvent.click(reply());

    expect(document.activeElement).toBe(box());
  });

  it("returns the focus to Reply after Cancel", async () => {
    actions();
    await userEvent.click(reply());

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(document.activeElement).toBe(reply());
  });
});
