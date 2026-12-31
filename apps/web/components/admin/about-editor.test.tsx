import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { components } from "@/lib/api/schema";
import { AboutEditor } from "./about-editor";

const { refreshPublicContent } = vi.hoisted(() => ({
  refreshPublicContent: vi.fn(),
}));
vi.mock("@/lib/admin/refresh-public-content", () => ({ refreshPublicContent }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

type About = components["schemas"]["AdminAboutResponse"];

const published: About = {
  id: 1,
  introduction: "Hi there.",
  stack: [
    { name: "backend", items: ["Kotlin", "Spring Boot"] },
    { name: "ops", items: ["Docker"] },
  ],
  revision: 1,
  status: "published",
  changedAt: "2026-12-22T10:00:00Z",
};

// Behaves like the API: saves are guarded by the lock token.
function fakeApi() {
  const api = {
    about: published,
    saved: [] as unknown[],
    published: [] as unknown[],
    // What the next publish is refused with.
    errors: null as null | { field: string; message: string }[],
    fetch: async (url: string, init: RequestInit = {}) => {
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      if (url === "/api/admin/about") return Response.json(api.about);
      if (url === "/api/admin/content/1/lock" && init.method === "POST") {
        return Response.json({ token: "token-1", expiresAt: "" });
      }
      if (url === "/api/admin/about/draft") {
        api.saved.push(body);
        const revision = body.revision + 1;
        const status = "published_with_changes" as const;
        api.about = { ...api.about, ...body, revision, status };
        return Response.json({ revision, status });
      }
      if (url === "/api/admin/content/1/publish") {
        if (api.errors) {
          return Response.json(
            { code: "publish_invalid", errors: api.errors },
            { status: 422 },
          );
        }
        api.published.push(body);
        return Response.json({ status: "published" });
      }
      if (url === "/admin/preview") {
        return Response.json({
          html: `<p>${body.markdown}</p>`,
          diagramErrors: [],
        });
      }
      return new Response(null, { status: 204 });
    },
  };
  vi.stubGlobal("fetch", api.fetch);
  return api;
}

const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

async function open(about = published) {
  const api = fakeApi();
  api.about = about;
  const view = render(<AboutEditor about={about} />);
  await pass();
  return { api, ...view };
}

const box = (name: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name });
const type = (name: string, value: string) =>
  fireEvent.change(box(name), { target: { value } });
const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const addItem = (group: number, value: string) => {
  const name = `Add item to group ${group}`;
  type(name, value);
  fireEvent.keyDown(box(name), { key: "Enter" });
};
const stackPreview = () =>
  within(screen.getByRole("region", { name: "Stack preview" }));

beforeEach(() => {
  vi.useFakeTimers();
  refreshPublicContent.mockReset();
  document.cookie = "XSRF-TOKEN=csrf";
});
afterEach(() => vi.useRealTimers());

describe("AboutEditor", () => {
  it("adds, changes and removes stack groups and saves them by itself", async () => {
    const { api } = await open();

    type("Name of group 1", "server");
    click("Remove Spring Boot");
    addItem(1, "PostgreSQL");
    click("Remove group 2");
    expect(document.activeElement).toBe(button("Add group"));
    click("Add group");
    type("Name of group 2", "frontend");
    addItem(2, "Next.js");

    expect(stackPreview().getByText("server")).toBeTruthy();
    expect(stackPreview().getByText("Next.js")).toBeTruthy();
    expect(stackPreview().queryByText("Docker")).toBeNull();
    await pass(2000);

    expect(api.saved).toEqual([
      {
        revision: 1,
        introduction: "Hi there.",
        stack: [
          { name: "server", items: ["Kotlin", "PostgreSQL"] },
          { name: "frontend", items: ["Next.js"] },
        ],
      },
    ]);
  });

  // A blur between press and release would grow the list and move the button.
  it("keeps the focus while Add group is pressed, then keeps the typed item", async () => {
    const { api } = await open();
    box("Add item to group 1").focus();
    type("Add item to group 1", "Go");

    expect(fireEvent.mouseDown(button("Add group"))).toBe(false);
    click("Add group");

    expect(document.activeElement).toBe(box("Name of group 3"));
    await pass(2000);
    expect(api.saved).toMatchObject([
      {
        stack: [
          { name: "backend", items: ["Kotlin", "Spring Boot", "Go"] },
          { name: "ops", items: ["Docker"] },
          { name: "", items: [] },
        ],
      },
    ]);
  });

  it("spaces the previewed introduction as the public page does", async () => {
    await open();
    await pass(400);

    const body = screen.getByText("Hi there.", {
      selector: "p",
    }).parentElement!;
    expect([...body.classList]).toEqual(
      expect.arrayContaining(["prose-p:my-4", "max-w-none", "leading-6"]),
    );
  });

  it("names the About page in its messages", async () => {
    const api = fakeApi();
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) =>
      url === "/api/admin/content/1/lock"
        ? new Response(null, { status: 500 })
        : api.fetch(url, init),
    );
    render(<AboutEditor about={published} />);
    await pass();

    expect(
      screen.getByText("Could not open this About page for editing."),
    ).toBeTruthy();
  });

  it("stops at ten groups", async () => {
    const stack = Array.from({ length: 10 }, (_, i) => ({
      name: `g${i}`,
      items: [],
    }));
    await open({ ...published, stack });

    expect(button("Add group").disabled).toBe(true);
  });

  it("publishes and expires the About page for readers", async () => {
    const { api } = await open();
    type("Name of group 2", "infra");

    click("Publish");
    await pass();

    expect(api.published).toEqual([{ revision: 2 }]);
    expect(refreshPublicContent).toHaveBeenCalledExactlyOnceWith("about");
  });

  it("marks the refused group fields and focuses the first", async () => {
    const { api } = await open();
    api.errors = [
      { field: "stack[0].items", message: "Must not be empty" },
      { field: "stack[1].name", message: "Must not be blank" },
    ];

    click("Publish");
    await pass();

    const items = box("Add item to group 1");
    expect(document.activeElement).toBe(items);
    expect(items.getAttribute("aria-invalid")).toBe("true");
    expect(box("Name of group 2").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Must not be empty")).toBeTruthy();

    addItem(1, "Go");
    expect(screen.queryByText("Must not be empty")).toBeNull();
    expect(screen.getByText("Must not be blank")).toBeTruthy();
  });

  it("offers neither unpublish nor delete, as About is always public", async () => {
    await open({ ...published, status: "published_with_changes" });

    click("More actions");
    await pass();

    const items = screen.getAllByRole("menuitem").map((i) => i.textContent);
    expect(items).toEqual(["Discard changes"]);
    expect(screen.queryByText("Unpublish first to delete.")).toBeNull();
  });
});
