import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AboutPage from "./page";

describe("AboutPage", () => {
  const html = renderToStaticMarkup(<AboutPage />);

  it("shows the prompt, heading and the stack window", () => {
    expect(html).toContain("~/about");
    expect(html).toContain("<h1");
    expect(html).toContain("stack.txt");
    expect(html).toContain("<dl");
  });

  it("lists every stack item as a badge", () => {
    for (const item of [
      "Kotlin",
      "Spring Boot",
      "PostgreSQL",
      "Next.js",
      "TypeScript",
      "Tailwind CSS",
      "OpenTelemetry",
      "Docker",
      "Caddy",
    ]) {
      expect(html).toContain(item);
    }
  });

  it("links to GitHub and Instagram under a Say hi heading", () => {
    expect(html).toContain("Say hi");
    expect(html).toContain("https://github.com/K-T-Ng");
    expect(html).toContain("https://www.instagram.com/kuoktong_ng/");
  });
});
