import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentUser } = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser }));

import { POST } from "./route";

const preview = (body: string) =>
  POST(new Request("http://web/admin/preview", { method: "POST", body }));
const markdown = (text: unknown) => preview(JSON.stringify({ markdown: text }));

beforeEach(() => {
  getCurrentUser.mockReset();
  getCurrentUser.mockResolvedValue({ id: 1, admin: true });
});

// The first render loads Shiki and Mermaid, which takes seconds on CI.
describe("POST /admin/preview", { timeout: 20_000 }, () => {
  it("renders the article as the public page does", async () => {
    const response = await markdown("## Title\n\n~~gone~~");

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const { html, diagramErrors } = await response.json();
    expect(html).toContain('<h2 id="title">');
    expect(html).toContain("<del>gone</del>");
    expect(diagramErrors).toEqual([]);
  });

  it("lists the diagrams that cannot be drawn", async () => {
    const response = await markdown("```mermaid\nflowchart LR\n  A -->\n```");

    const { diagramErrors } = await response.json();
    expect(diagramErrors).toEqual([
      { line: expect.any(Number), message: expect.any(String) },
    ]);
  });

  it.each([
    ["a signed-out visitor", null, 401],
    ["a signed-in reader", { id: 2, admin: false }, 403],
  ])("refuses %s", async (_, user, status) => {
    getCurrentUser.mockResolvedValue(user);

    const response = await markdown("# secret");

    expect(response.status).toBe(status);
    expect(await response.text()).toBe("");
  });

  it.each([
    ["is not JSON", "nope"],
    ["is null", "null"],
    ["has no text", "{}"],
    ["is too long", JSON.stringify({ markdown: "a".repeat(200_001) })],
  ])("rejects a body that %s", async (_, body) => {
    expect((await preview(body)).status).toBe(400);
  });
});
