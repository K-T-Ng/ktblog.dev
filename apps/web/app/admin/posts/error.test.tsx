import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AdminPostsError from "./error";

describe("AdminPostsError", () => {
  it("announces the failure and offers a retry button", () => {
    const html = renderToStaticMarkup(<AdminPostsError retry={() => {}} />);

    expect(html).toContain('role="alert"');
    expect(html).toContain("Posts could not be loaded");
    expect(html).toContain("Try again");
  });
});
