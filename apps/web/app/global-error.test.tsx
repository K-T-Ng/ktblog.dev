import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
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
});
