import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/engagement", () => ({ fetchEngagement: read }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

import { PostLike } from "./post-like";

const engagement = (commenting: "allowed" | "sign_in_required" | "banned") => ({
  likeCount: 2,
  commentCount: 0,
  liked: commenting === "allowed",
  commenting,
});

describe("PostLike", () => {
  beforeEach(() => read.mockReset());

  it("gives a signed-in reader the toggle in its current state", async () => {
    read.mockResolvedValue(engagement("allowed"));

    render(await PostLike({ slug: "a" }));

    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByText("Was this useful?")).toBeTruthy();
    expect(read).toHaveBeenCalledWith("a");
  });

  it("gives a signed-out reader the link to sign-in", async () => {
    read.mockResolvedValue(engagement("sign_in_required"));

    render(await PostLike({ slug: "a" }));

    expect(screen.getByRole("link").getAttribute("href")).toBe(
      "/login?next=%2Fposts%2Fa",
    );
  });

  it("gives a banned reader a disabled button", async () => {
    read.mockResolvedValue(engagement("banned"));

    render(await PostLike({ slug: "a" }));

    expect(screen.getByRole<HTMLButtonElement>("button").disabled).toBe(true);
  });

  it("shows nothing when the state cannot be read", async () => {
    read.mockResolvedValue(null);

    expect(await PostLike({ slug: "a" })).toBeNull();
  });
});
