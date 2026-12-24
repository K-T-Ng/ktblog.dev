import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { components } from "@/lib/api/schema";
import { PostEditor } from "./post-editor";

type Post = components["schemas"]["AdminPostResponse"];

const draft: Post = {
  id: 7,
  title: "",
  slug: "",
  summary: "",
  body: "",
  revision: 1,
  status: "draft",
  slugFixed: false,
  changedAt: "2026-12-22T10:00:00Z",
};

const problem = (status: number, code: string) =>
  Response.json({ status, code }, { status });

// Behaves like the API: one lock token at a time, saves guarded by it.
function fakeApi(stored: Partial<Post> = {}) {
  const api = {
    post: { ...draft, ...stored },
    holder: null as string | null,
    issued: 0,
    calls: [] as string[],
    saved: [] as unknown[],
    fetch: vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const token = new Headers(init.headers).get("X-Edit-Lock");
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      api.calls.push(`${method} ${url}`);
      if (url === "/api/admin/posts/7") return Response.json(api.post);
      if (url === "/api/admin/content/7/lock" && method === "POST") {
        if (api.holder && !body.takeOver) {
          return problem(409, "edit_lock_held");
        }
        api.holder = `token-${++api.issued}`;
        return Response.json({ token: api.holder, expiresAt: "" });
      }
      if (url === "/api/admin/content/7/lock" && method === "DELETE") {
        if (token === api.holder) api.holder = null;
        return new Response(null, { status: 204 });
      }
      if (token !== api.holder) return problem(409, "edit_lock_lost");
      if (method === "PUT" && url.endsWith("/draft")) {
        if (api.post.slugFixed && body.slug !== api.post.slug) {
          return problem(409, "action_not_allowed");
        }
        if (body.revision !== api.post.revision) {
          return problem(409, "revision_conflict");
        }
        api.saved.push(body);
        api.post = { ...api.post, ...body, revision: body.revision + 1 };
        return Response.json({
          revision: api.post.revision,
          status: api.post.status,
        });
      }
      return Response.json({ token, expiresAt: "" });
    }),
  };
  vi.stubGlobal("fetch", api.fetch);
  return api;
}

const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

async function open(api: ReturnType<typeof fakeApi>) {
  const view = render(<PostEditor post={api.post} />);
  await pass();
  return view;
}

const field = (name: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name });
const type = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });
const alertText = () => screen.queryByRole("alert")?.textContent ?? "";
const calls = (api: ReturnType<typeof fakeApi>, call: string) =>
  api.calls.filter((made) => made === call).length;

async function pressSave() {
  fireEvent.keyDown(window, { key: "s", ctrlKey: true });
  await pass();
}

const LOCK = "/api/admin/content/7/lock";

beforeEach(() => {
  vi.useFakeTimers();
  document.cookie = "XSRF-TOKEN=csrf";
});
afterEach(() => vi.useRealTimers());

describe("PostEditor", () => {
  it("takes the lock and then edits the latest saved copy", async () => {
    const api = fakeApi({ title: "Old", revision: 3 });
    render(<PostEditor post={api.post} />);
    expect(field("Title").readOnly).toBe(true);
    api.post = { ...api.post, title: "Newer", revision: 4 };

    await pass();

    expect(field("Title").value).toBe("Newer");
    expect(field("Title").readOnly).toBe(false);
    expect(alertText()).toBe("");
  });

  it("retries once, a second later, while a reload still holds the lock", async () => {
    const api = fakeApi();
    api.holder = "old-page";
    await open(api);
    expect(alertText()).toBe("");
    api.holder = null;

    await pass(1000);

    expect(field("Title").readOnly).toBe(false);
    expect(calls(api, `POST ${LOCK}`)).toBe(2);
  });

  it("is read-only while held elsewhere, until taken over", async () => {
    const api = fakeApi({ title: "Mine" });
    api.holder = "other-tab";
    await open(api);
    await pass(60_000);

    expect(alertText()).toContain(
      "This is being edited in another tab or device.",
    );
    expect(field("Title").readOnly).toBe(true);
    expect(calls(api, `POST ${LOCK}`)).toBe(2);

    api.post = { ...api.post, title: "Theirs", revision: 2 };
    fireEvent.click(screen.getByRole("button", { name: "Take over" }));
    await pass();

    expect(field("Title").value).toBe("Theirs");
    expect(field("Title").readOnly).toBe(false);
    expect(alertText()).toBe("");
  });

  it("renews every 30 seconds and turns read-only once taken over, keeping the text", async () => {
    const api = fakeApi();
    await open(api);
    await pass(30_000);
    expect(calls(api, `PUT ${LOCK}`)).toBe(1);
    type("Body (Markdown)", "unsaved words");
    api.holder = "other-tab";

    await pass(30_000);

    expect(alertText()).toContain("Editing continued somewhere else.");
    expect(field("Body (Markdown)").readOnly).toBe(true);
    expect(field("Body (Markdown)").value).toBe("unsaved words");
    await pass(30_000);
    expect(calls(api, `PUT ${LOCK}`)).toBe(2);
  });

  it("turns read-only when a save finds the lock gone", async () => {
    const api = fakeApi();
    await open(api);
    type("Title", "Late");
    api.holder = "other-tab";

    await pressSave();

    expect(alertText()).toContain("Editing continued somewhere else.");
    expect(field("Title").value).toBe("Late");
  });

  it.each([
    ["the editor closes", (view: { unmount: () => void }) => view.unmount()],
    ["the page is left", () => fireEvent(window, new Event("pagehide"))],
  ])("releases the lock when %s", async (_, leave) => {
    const api = fakeApi();
    const view = await open(api);

    leave(view);
    await pass();

    expect(api.holder).toBeNull();
    expect(api.fetch).toHaveBeenLastCalledWith(
      LOCK,
      expect.objectContaining({ method: "DELETE", keepalive: true }),
    );
  });

  it("releases a lock that arrives after the editor has closed", async () => {
    const api = fakeApi();
    const view = render(<PostEditor post={api.post} />);

    view.unmount();
    await pass();

    expect(api.holder).toBeNull();
  });

  it("takes the lock again when the page comes back from the back/forward cache", async () => {
    const api = fakeApi();
    await open(api);
    fireEvent(window, new Event("pagehide"));
    await pass();

    fireEvent(window, new PageTransitionEvent("pageshow", { persisted: true }));
    await pass();

    expect(api.holder).toBe("token-2");
    expect(field("Title").readOnly).toBe(false);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }])(
    "saves all fields with S and %j",
    async (modifier) => {
      const api = fakeApi();
      await open(api);
      type("Title", "Locks");
      type("Summary", "Short");
      type("Body (Markdown)", "Long");
      expect(screen.getByText("Unsaved changes")).toBeTruthy();

      const handled = !fireEvent.keyDown(window, { key: "s", ...modifier });
      await pass();

      expect(handled).toBe(true);
      expect(api.saved).toEqual([
        {
          revision: 1,
          title: "Locks",
          slug: "locks",
          summary: "Short",
          body: "Long",
        },
      ]);
      expect(screen.getByText(/^Saved \d\d:\d\d$/)).toBeTruthy();
    },
  );

  it("runs one save at a time and sends later changes in the next one", async () => {
    const api = fakeApi();
    await open(api);
    type("Title", "One");
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    type("Title", "Two");
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });

    await pass();

    expect(api.saved).toMatchObject([
      { revision: 1, title: "One" },
      { revision: 2, title: "Two" },
    ]);
  });

  it("keeps the text and says so when a save fails", async () => {
    const api = fakeApi();
    await open(api);
    type("Title", "Kept");
    api.fetch.mockRejectedValueOnce(new TypeError("network down"));

    await pressSave();

    expect(alertText()).toContain("Could not save.");
    expect(field("Title").value).toBe("Kept");
    await pressSave();
    expect(api.saved).toMatchObject([{ title: "Kept" }]);
    expect(alertText()).toBe("");
  });

  it("offers another try when the post cannot be opened", async () => {
    const api = fakeApi();
    api.fetch.mockRejectedValueOnce(new TypeError("network down"));
    await open(api);
    expect(field("Title").readOnly).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await pass();

    expect(field("Title").readOnly).toBe(false);
  });

  it("lets the slug follow the title until the slug is edited", async () => {
    await open(fakeApi());

    type("Title", "Edit Locks");
    expect(field("Slug").value).toBe("edit-locks");
    type("Slug", "locks");
    type("Title", "Edit locks, again");

    expect(field("Slug").value).toBe("locks");
  });

  it.each([
    ["was typed by hand earlier", { title: "Edit locks", slug: "locks" }],
    [
      "is fixed by a publish",
      { title: "Locks", slug: "locks", slugFixed: true },
    ],
  ])("leaves a slug alone that %s", async (_, stored) => {
    await open(fakeApi(stored));

    type("Title", "Another title");

    expect(field("Slug").value).toBe("locks");
  });

  it("does not let a fixed slug be edited", async () => {
    await open(fakeApi({ slug: "locks", slugFixed: true }));

    expect(field("Slug").readOnly).toBe(true);
  });

  it("takes the stored slug once a publish elsewhere has fixed it", async () => {
    const api = fakeApi({ title: "Locks", slug: "locks" });
    await open(api);
    type("Title", "Leases");
    api.holder = "other-tab";
    await pass(30_000);
    // Publishing fixes the slug and leaves the revision as it is.
    api.post = { ...api.post, status: "published", slugFixed: true };

    fireEvent.click(screen.getByRole("button", { name: "Take over" }));
    await pass();
    await pressSave();

    expect(field("Slug").value).toBe("locks");
    expect(api.saved).toMatchObject([{ title: "Leases", slug: "locks" }]);
    expect(alertText()).toBe("");
  });

  it("drops a copy that arrives after the page was left", async () => {
    const api = fakeApi({ title: "Old" });
    const stale = Response.json(api.post);
    let answer = () => {};
    const respond = api.fetch.getMockImplementation()!;
    let held = false;
    api.fetch.mockImplementation((url, init) => {
      if (url !== "/api/admin/posts/7" || held) return respond(url, init);
      held = true;
      return new Promise((resolve) => (answer = () => resolve(stale)));
    });
    await open(api);
    fireEvent(window, new Event("pagehide"));
    fireEvent(window, new PageTransitionEvent("pageshow", { persisted: true }));
    await pass();
    type("Title", "Saved");
    await pressSave();
    type("Title", "Typed later");

    answer();
    await pass();
    await pressSave();

    expect(field("Title").value).toBe("Typed later");
    expect(api.saved).toMatchObject([
      { revision: 1, title: "Saved" },
      { revision: 2, title: "Typed later" },
    ]);
  });

  it("asks to copy and reload when the stored post has moved on", async () => {
    const api = fakeApi();
    await open(api);
    type("Title", "Mine");
    api.post = { ...api.post, revision: 2 };

    await pressSave();

    expect(alertText()).toContain("Copy any text you want to keep");
    expect(alertText()).toContain("reload the page");
    expect(alertText()).not.toContain("Ctrl/Cmd+S");
    expect(field("Title").value).toBe("Mine");
  });
});
