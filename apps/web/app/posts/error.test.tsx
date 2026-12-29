import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import PostsError from "./error";

describe("PostsError", () => {
  it("announces the failure and offers a retry button", () => {
    const html = renderToStaticMarkup(<PostsError retry={() => {}} />);

    expect(html).toContain('role="alert"');
    expect(html).toContain("Posts are temporarily unavailable");
    expect(html).toContain("Try again");
    expect(html).toContain('href="/"');
    expect(html).toContain("error");
  });

  it('retries when "Try again" is clicked', () => {
    const retry = vi.fn();
    render(<PostsError retry={retry} />);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(retry).toHaveBeenCalledTimes(1);
  });
});
