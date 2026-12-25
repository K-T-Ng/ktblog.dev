import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchAbout } = vi.hoisted(() => ({ fetchAbout: vi.fn() }));
vi.mock("@/lib/api/about", () => ({ fetchAbout }));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));

import AboutPage from "./page";

async function page() {
  const stream = await renderToReadableStream(<AboutPage />);
  await stream.allReady;
  return new Response(stream).text();
}

beforeEach(() => {
  fetchAbout.mockResolvedValue({
    introduction: "Hi, I write **software**.\n\nSecond paragraph.",
    stack: [
      { name: "backend", items: ["Kotlin", "Spring Boot"] },
      { name: "ops", items: ["Docker"] },
    ],
  });
});

// The first render loads the highlighter and Mermaid, which can take seconds.
describe("AboutPage", { timeout: 20_000 }, () => {
  it("renders the published introduction as Markdown", async () => {
    const html = await page();

    expect(html).toContain("~/about");
    expect(html).toContain("<h1");
    expect(html).toContain("<strong>software</strong>");
    expect(html).toContain("<p>Second paragraph.</p>");
  });

  it("lists the published stack in the stack window", async () => {
    const html = await page();

    expect(html).toContain("stack.txt");
    expect(html).toContain("<dl");
    for (const text of ["backend", "Kotlin", "Spring Boot", "ops", "Docker"]) {
      expect(html).toContain(text);
    }
  });

  it("leaves the window out when there is no stack", async () => {
    fetchAbout.mockResolvedValue({ introduction: "Hi.", stack: [] });

    expect(await page()).not.toContain("stack.txt");
  });

  it("links to GitHub and Instagram under a Say hi heading", async () => {
    const html = await page();

    expect(html).toContain("Say hi");
    expect(html).toContain("https://github.com/K-T-Ng");
    expect(html).toContain("https://www.instagram.com/kuoktong_ng/");
  });
});
