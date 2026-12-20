import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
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
});
