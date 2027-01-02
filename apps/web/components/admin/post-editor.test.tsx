import { Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { components } from "@/lib/api/schema";
import { useFakeRequestTimeouts } from "@/test-utils/fake-request-timeouts";
import { PostEditor } from "./post-editor";

const { refreshPublicContent, replace, refresh } = vi.hoisted(() => ({
  refreshPublicContent: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/admin/refresh-public-content", () => ({
  refreshPublicContent,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));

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
    signedIn: true,
    // Saves whose answer gets lost after the API has stored them.
    lostAnswers: 0,
    // Every save request, accepted or not.
    sent: [] as unknown[],
    // What the next publish is refused with.
    refusal: null as null | { status: number; code: string; errors?: object },
    published: [] as unknown[],
    deleted: false,
    // Set to make every save fail.
    savesFail: false,
    // Requests, as "METHOD url", that are never answered.
    hung: new Set<string>(),
    fetch: vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const token = new Headers(init.headers).get("X-Edit-Lock");
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      api.calls.push(`${method} ${url}`);
      if (api.hung.has(`${method} ${url}`)) {
        const signal = init.signal;
        return new Promise<Response>((_, reject) => {
          signal?.addEventListener("abort", () => reject(signal.reason));
        });
      }
      if (url === "/admin/preview") {
        return Response.json({
          html: `<p>preview of ${body.markdown}</p>`,
          diagramErrors: [],
        });
      }
      if (url.endsWith("/draft")) api.sent.push(body);
      if (!api.signedIn) return new Response(null, { status: 401 });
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
      if (api.savesFail && url.endsWith("/draft")) {
        return new Response(null, { status: 503 });
      }
      if (url === "/api/admin/content/7/publish") {
        if (api.refusal) {
          const { status } = api.refusal;
          return Response.json(api.refusal, { status });
        }
        if (body.revision !== api.post.revision) {
          return problem(409, "revision_conflict");
        }
        api.published.push(body);
        api.post = { ...api.post, status: "published", slugFixed: true };
        return Response.json({ status: "published" });
      }
      if (url === "/api/admin/content/7/unpublish") {
        if (api.post.status === "draft") {
          return problem(409, "action_not_allowed");
        }
        api.post = { ...api.post, status: "draft" };
        if (api.lostAnswers > 0) {
          api.lostAnswers -= 1;
          throw new TypeError("connection reset");
        }
        return Response.json({ status: "draft" });
      }
      if (url === "/api/admin/content/7/discard") {
        const revision = api.post.revision + 1;
        api.post = {
          ...api.post,
          title: "As published",
          status: "published",
          revision,
        };
        return Response.json({ revision, status: "published" });
      }
      if (url === "/api/admin/content/7" && method === "DELETE") {
        api.deleted = true;
        return new Response(null, { status: 204 });
      }
      if (method === "PUT" && url.endsWith("/draft")) {
        if (api.post.slugFixed && body.slug !== api.post.slug) {
          return problem(409, "action_not_allowed");
        }
        const stored: Record<string, unknown> = api.post;
        const isResend =
          body.revision === api.post.revision - 1 &&
          ["title", "slug", "summary", "body"].every(
            (name) => stored[name] === body[name],
          );
        if (isResend) {
          const { revision, status } = api.post;
          return Response.json({ revision, status });
        }
        if (body.revision !== api.post.revision) {
          return problem(409, "revision_conflict");
        }
        api.saved.push(body);
        api.post = { ...api.post, ...body, revision: body.revision + 1 };
        if (api.lostAnswers > 0) {
          api.lostAnswers -= 1;
          throw new TypeError("connection reset");
        }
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

const DRAFT = "PUT /api/admin/posts/7/draft";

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
const body = () => screen.getByRole("textbox", { name: "Body (Markdown)" });
const bodyEditor = () => EditorView.findFromDOM(body())!;
const bodyText = () => bodyEditor().state.doc.toString();
const bodyReadOnly = () => body().getAttribute("aria-readonly") === "true";
const typeBody = (value: string) =>
  act(() => {
    const { length } = bodyEditor().state.doc;
    bodyEditor().dispatch({
      changes: { from: 0, to: length, insert: value },
      annotations: Transaction.userEvent.of("input.type"),
    });
  });
const alertText = () => screen.queryByRole("alert")?.textContent ?? "";
const calls = (api: ReturnType<typeof fakeApi>, call: string) =>
  api.calls.filter((made) => made === call).length;

async function pressSave() {
  fireEvent.keyDown(window, { key: "s", ctrlKey: true });
  await pass();
}

const LOCK = "/api/admin/content/7/lock";
const REFRESH = "POST /admin/refresh";

beforeEach(() => {
  vi.useFakeTimers();
  refreshPublicContent.mockReset();
  replace.mockReset();
  refresh.mockReset();
  document.cookie = "XSRF-TOKEN=csrf";
  vi.spyOn(window, "addEventListener");
  useFakeRequestTimeouts();
});
afterEach(() => {
  vi.useRealTimers();
  // A leave warning outlives its editor while text is unsaved; drop it here.
  for (const [type, listener] of vi.mocked(window.addEventListener).mock
    .calls) {
    if (type === "beforeunload") window.removeEventListener(type, listener);
  }
});

const closingWarns = () =>
  !fireEvent(window, new Event("beforeunload", { cancelable: true }));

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
    await pass(29_000);
    typeBody("unsaved words");
    api.holder = "other-tab";

    await pass(1_000);

    expect(alertText()).toContain("Editing continued somewhere else.");
    expect(bodyReadOnly()).toBe(true);
    expect(bodyText()).toBe("unsaved words");
    expect(alertText()).toContain("copy button");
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
      typeBody("Long");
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

  it("previews the body while it is typed", async () => {
    await open(fakeApi({ body: "Stored" }));
    await pass(400);
    expect(screen.getByText("preview of Stored")).toBeTruthy();

    typeBody("Typed");
    await pass(400);

    expect(screen.getByText("preview of Typed")).toBeTruthy();
  });

  it("switches between writing and the preview on narrow screens", async () => {
    await open(fakeApi());
    const tab = (name: string) => screen.getByRole("button", { name });
    const pressed = () =>
      ["Write", "Preview"].map((name) =>
        tab(name).getAttribute("aria-pressed"),
      );
    const panelOf = (element: Element) => element.closest("[data-panel]")!;
    const preview = () =>
      screen.getByText("The preview appears here while you type.");
    expect(pressed()).toEqual(["true", "false"]);
    expect(panelOf(preview()).className).toContain("max-lg:hidden");

    fireEvent.click(tab("Preview"));

    expect(pressed()).toEqual(["false", "true"]);
    expect(panelOf(preview()).className).not.toContain("max-lg:hidden");
    expect(panelOf(body()).className).toContain("max-lg:hidden");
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
    // The slug that followed the unsaved title is reported as replaced.
    expect(alertText()).toContain("Unsaved text was replaced.");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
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

describe("PostEditor autosave", () => {
  const saveStatus = () =>
    document.querySelector('[aria-live="polite"]')?.textContent;

  it("saves two seconds after the last change", async () => {
    const api = fakeApi();
    await open(api);
    type("Title", "On");
    await pass(1_500);
    type("Title", "One");
    await pass(1_999);
    expect(api.saved).toEqual([]);

    await pass(1);

    expect(api.saved).toMatchObject([{ revision: 1, title: "One" }]);
    await pass(60_000);
    expect(api.sent).toHaveLength(1);
  });

  it("retries the same payload after 2, 5, 10 and then every 30 seconds", async () => {
    const api = fakeApi();
    await open(api);
    const answer = api.fetch.getMockImplementation()!;
    let down = true;
    api.fetch.mockImplementation(async (url, init) => {
      if (!down || !url.endsWith("/draft")) return answer(url, init);
      api.sent.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 503 });
    });
    type("Title", "First");
    await pass(2_000);
    expect(saveStatus()).toBe("Save failed, retrying…");
    type("Title", "Second");

    let attempts = 1;
    for (const wait of [2_000, 5_000, 10_000, 30_000, 30_000]) {
      await pass(wait - 1);
      expect(api.sent).toHaveLength(attempts);
      await pass(1);
      expect(api.sent).toHaveLength(++attempts);
    }
    down = false;
    await pass(30_000);

    expect(api.saved).toMatchObject([
      { revision: 1, title: "First" },
      { revision: 2, title: "Second" },
    ]);
    expect(api.sent.slice(0, -1)).toEqual(
      Array(attempts + 1)
        .fill(0)
        .map(() => expect.objectContaining({ title: "First" })),
    );
    expect(alertText()).toBe("");
  });

  it("sends newer text once a save whose answer was lost is confirmed", async () => {
    const api = fakeApi();
    await open(api);
    api.lostAnswers = 1;
    type("Title", "First");
    await pass(2_000);
    type("Title", "Second");

    await pass(2_000);

    expect(api.post).toMatchObject({ title: "Second", revision: 3 });
    expect(alertText()).toBe("");
  });

  it("keeps newer text when taking over after a lost answer", async () => {
    const api = fakeApi();
    await open(api);
    api.lostAnswers = 1;
    type("Title", "First");
    await pass(2_000);
    type("Title", "Second");
    api.holder = "other-tab";
    await pass(2_000);

    fireEvent.click(screen.getByRole("button", { name: "Take over" }));
    await pass();
    expect(field("Title").value).toBe("Second");
    await pass(2_000);

    expect(api.post).toMatchObject({ title: "Second", revision: 3 });
  });

  it("sends the current text after the API refused a save", async () => {
    const api = fakeApi();
    await open(api);
    api.fetch.mockResolvedValueOnce(problem(400, "bad_request"));
    type("Title", "Refused");
    await pass(2_000);
    type("Title", "Accepted");

    await pass(2_000);

    expect(api.saved).toMatchObject([{ title: "Accepted" }]);
  });

  it("does not retry when the stored post has moved on", async () => {
    const api = fakeApi();
    await open(api);
    api.post = { ...api.post, revision: 2 };
    type("Title", "Mine");
    await pass(2_000);
    type("Title", "Still mine");

    await pass(60_000);

    expect(api.sent).toHaveLength(1);
    expect(saveStatus()).toBe("Save failed");
  });

  it.each([
    [
      "Retry",
      () => fireEvent.click(screen.getByRole("button", { name: "Retry" })),
    ],
    ["the window gets focus", () => fireEvent(window, new Event("focus"))],
    [
      "the tab is shown again",
      () => fireEvent(document, new Event("visibilitychange")),
    ],
  ])(
    "keeps the text while signed out and saves it on %s",
    async (_, comeBack) => {
      const api = fakeApi();
      await open(api);
      api.signedIn = false;
      type("Title", "Kept");
      await pass(2_000);

      expect(alertText()).toContain("Sign-in expired");
      const link = screen.getByRole("link", { name: /Sign in/ });
      expect(link.getAttribute("href")).toBe("/login?next=%2Fadmin");
      expect(link.getAttribute("target")).toBe("_blank");
      await pass(20_000);
      expect(api.sent).toHaveLength(1);
      expect(field("Title").value).toBe("Kept");

      api.signedIn = true;
      comeBack();
      await pass();

      expect(api.saved).toMatchObject([{ title: "Kept" }]);
      expect(alertText()).toBe("");
    },
  );

  it("says that sign-in expired when a renewal finds it out, until it is back", async () => {
    const api = fakeApi();
    await open(api);
    api.signedIn = false;
    await pass(30_000);
    expect(alertText()).toContain("Sign-in expired");

    api.signedIn = true;
    await pass(30_000);

    expect(alertText()).toBe("");
  });

  it("warns about closing only while text is unsaved", async () => {
    const api = fakeApi();
    await open(api);
    expect(closingWarns()).toBe(false);
    type("Title", "Unsaved");
    expect(closingWarns()).toBe(true);

    await pass(2_000);

    expect(closingWarns()).toBe(false);
    api.lostAnswers = 1;
    type("Title", "Changed");
    await pass(2_000);
    type("Title", "Unsaved");
    // The API may hold "Changed", so the screen's text is not known to be saved.
    expect(closingWarns()).toBe(true);
  });

  it("saves unsaved text before releasing the lock when the editor closes", async () => {
    const api = fakeApi();
    const view = await open(api);
    type("Title", "One");
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    type("Title", "Two");

    view.unmount();
    await pass();

    expect(api.post.title).toBe("Two");
    expect(api.holder).toBeNull();
  });

  // Navigating within the app hides the page: effects stop, state is kept.
  const app = (api: ReturnType<typeof fakeApi>, mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <PostEditor post={api.post} />
    </Activity>
  );

  it.each([
    [
      "sign-in has expired",
      (api: ReturnType<typeof fakeApi>) => {
        api.signedIn = false;
      },
    ],
    [
      "the lock is lost",
      (api: ReturnType<typeof fakeApi>) => {
        api.holder = "other-tab";
      },
    ],
  ])(
    "still warns about closing after leaving the editor when %s",
    async (_, breakSaving) => {
      const api = fakeApi();
      const view = render(app(api, "visible"));
      await pass();
      breakSaving(api);
      type("Title", "Unsaved");
      await pass(2_000);

      view.rerender(app(api, "hidden"));
      await pass();

      expect(closingWarns()).toBe(true);
    },
  );

  it("stops warning once the last save of a left editor gets through", async () => {
    const api = fakeApi();
    const view = render(app(api, "visible"));
    await pass();
    type("Title", "One");

    view.rerender(app(api, "hidden"));
    await pass();

    expect(api.post.title).toBe("One");
    expect(closingWarns()).toBe(false);
    view.rerender(app(api, "visible"));
    await pass();
    expect(closingWarns()).toBe(false);
  });

  it("drops the sign-in banner when signing in again finds the lock taken", async () => {
    const api = fakeApi();
    await open(api);
    api.signedIn = false;
    type("Title", "Mine");
    await pass(2_000);
    api.signedIn = true;
    api.holder = "other-tab";

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await pass();

    expect(screen.queryByText("Sign-in expired.")).toBeNull();
    expect(alertText()).toContain("Editing continued somewhere else.");
  });

  it.each([
    ["taking the lock", "/api/admin/content/7/lock"],
    ["loading the copy", "/api/admin/posts/7"],
  ])(
    "offers to sign in when %s finds the sign-in expired, then opens the post",
    async (_, expired) => {
      const api = fakeApi();
      const answer = api.fetch.getMockImplementation()!;
      let signedIn = false;
      api.fetch.mockImplementation(async (url, init) =>
        url === expired && !signedIn
          ? new Response(null, { status: 401 })
          : answer(url, init),
      );
      await open(api);
      expect(screen.getByText("Sign-in expired.")).toBeTruthy();
      // Not the connection's fault, so nothing says so.
      expect(screen.getAllByRole("alert")).toHaveLength(1);

      signedIn = true;
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await pass();

      expect(screen.queryByText("Sign-in expired.")).toBeNull();
      expect(field("Title").readOnly).toBe(false);
    },
  );

  it("asks for the lock once when both return events arrive together", async () => {
    const api = fakeApi();
    api.signedIn = false;
    await open(api);
    api.signedIn = true;

    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
    });
    await pass(1_000);

    expect(calls(api, `POST ${LOCK}`)).toBe(2);
    expect(field("Title").readOnly).toBe(false);
    expect(alertText()).toBe("");
  });

  it.each([
    ["has arrived", true],
    ["is still loading", false],
  ])(
    "takes over a lock lost while the copy loaded, when the copy %s",
    async (_, arrives) => {
      const api = fakeApi();
      const respond = api.fetch.getMockImplementation()!;
      let answer = () => {};
      let held = false;
      api.fetch.mockImplementation((url, init) => {
        if (url !== "/api/admin/posts/7" || held) return respond(url, init);
        held = true;
        return new Promise((resolve) => {
          answer = () => resolve(Response.json(api.post));
        });
      });
      await open(api);
      api.holder = "other-tab";
      await pass(30_000);
      if (arrives) answer();
      await pass();

      fireEvent.click(screen.getByRole("button", { name: "Take over" }));
      await pass();

      expect(field("Title").readOnly).toBe(false);
      expect(alertText()).toBe("");
    },
  );
});

describe("PostEditor publishing", () => {
  const button = (name: string) =>
    screen.getByRole<HTMLButtonElement>("button", { name });
  const press = async (name: string) => {
    fireEvent.click(button(name));
    await pass();
  };
  const openMenu = () => press("More actions");
  const item = (name: string) => screen.getByRole("menuitem", { name });
  const choose = async (name: string) => {
    await openMenu();
    fireEvent.click(item(name));
    await pass();
  };
  const confirm = async (name: string) => {
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name }),
    );
    await pass();
  };
  const published = { title: "Locks", slug: "locks", status: "published" };
  const described = (element: HTMLElement) =>
    document.getElementById(element.getAttribute("aria-describedby")!)
      ?.textContent;

  it("saves pending changes and then publishes the revision on screen", async () => {
    const api = fakeApi();
    await open(api);
    type("Title", "Locks");

    fireEvent.click(button("Publish"));
    expect(field("Title").readOnly).toBe(true);
    await pass();

    expect(api.saved).toMatchObject([{ revision: 1, title: "Locks" }]);
    expect(api.published).toEqual([{ revision: 2 }]);
    expect(screen.getByText("Published")).toBeTruthy();
    expect(field("Title").readOnly).toBe(false);
    expect(field("Slug").readOnly).toBe(true);
    expect(refreshPublicContent).toHaveBeenCalledExactlyOnceWith("posts");
  });

  it("does not publish when the changes cannot be saved", async () => {
    const api = fakeApi();
    await open(api);
    type("Title", "Mine");
    api.fetch.mockRejectedValueOnce(new TypeError("network down"));

    await press("Publish");

    expect(api.published).toEqual([]);
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toContainEqual(expect.stringContaining("Could not save."));
  });

  it("shows publish errors at their fields and focuses the first", async () => {
    const api = fakeApi();
    await open(api);
    api.refusal = {
      status: 422,
      code: "publish_invalid",
      errors: [
        { field: "summary", message: "Must not be blank" },
        { field: "title", message: "Must not be blank" },
      ],
    };

    await press("Publish");

    for (const name of ["Title", "Summary"]) {
      expect(field(name).getAttribute("aria-invalid")).toBe("true");
      expect(described(field(name))).toBe("Must not be blank");
    }
    expect(document.activeElement).toBe(field("Title"));
    expect(alertText()).toContain("This cannot be published yet.");
    expect(refreshPublicContent).not.toHaveBeenCalled();

    type("Title", "Locks");

    expect(field("Title").getAttribute("aria-invalid")).toBeNull();
    // The slug follows the title, so only the summary is still refused.
    expect(field("Summary").getAttribute("aria-invalid")).toBe("true");
  });

  it("shows the Markdown box and focuses it when the body is refused", async () => {
    const api = fakeApi();
    await open(api);
    fireEvent.click(button("Preview"));
    api.refusal = {
      status: 422,
      code: "publish_invalid",
      errors: [{ field: "body", message: "Must not be blank" }],
    };

    await press("Publish");

    expect(button("Write").getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(body());
    expect(body().getAttribute("aria-invalid")).toBe("true");
    expect(described(body())).toBe("Must not be blank");
  });

  it("says at the slug that another post has it", async () => {
    const api = fakeApi({ title: "Locks", slug: "locks" });
    await open(api);
    api.refusal = { status: 409, code: "slug_taken" };

    await press("Publish");

    expect(described(field("Slug"))).toBe(
      "Another post already uses this slug.",
    );
    expect(document.activeElement).toBe(field("Slug"));
  });

  it("says when publishing fails for another reason", async () => {
    const api = fakeApi();
    await open(api);
    api.refusal = { status: 500, code: "internal_error" };

    await press("Publish");

    expect(alertText()).toContain("Could not publish. Try again.");
  });

  it("turns read-only when publishing finds the lock gone", async () => {
    const api = fakeApi();
    await open(api);
    api.holder = "other-tab";

    await press("Publish");

    expect(alertText()).toContain("Editing continued somewhere else.");
    expect(button("Publish").disabled).toBe(true);
    expect(button("More actions").disabled).toBe(true);
  });

  it("offers Retry when the public pages could not be refreshed", async () => {
    await open(fakeApi());
    refreshPublicContent.mockRejectedValueOnce(new Error("offline"));

    await press("Publish");

    expect(alertText()).toContain(
      "Published, but readers may see the old version for up to 5 minutes.",
    );
    await press("Retry");
    expect(refreshPublicContent).toHaveBeenCalledTimes(2);
    expect(alertText()).toBe("");
  });

  // The browser's Back button would otherwise show the admin list as it was.
  it("drops the browser's route cache once the public pages are refreshed", async () => {
    let answer = () => {};
    refreshPublicContent.mockReturnValue(
      new Promise<void>((resolve) => (answer = resolve)),
    );
    await open(fakeApi());

    await press("Publish");
    // Sooner, the list could be read again before the public pages expired.
    expect(refresh).not.toHaveBeenCalled();
    answer();
    await pass();

    expect(refresh).toHaveBeenCalledOnce();
  });

  // Reading the page again while the server cannot serve it would replace the
  // editor, and the notice with it.
  it("leaves the page alone until a Retry of a failed refresh succeeds", async () => {
    refreshPublicContent.mockRejectedValueOnce(new Error("offline"));
    await open(fakeApi());

    await press("Publish");
    expect(refresh).not.toHaveBeenCalled();
    await press("Retry");

    expect(refresh).toHaveBeenCalledOnce();
  });

  it.each([
    ["draft", { "Discard changes": true, Unpublish: true, "Delete…": false }],
    [
      "published",
      { "Discard changes": false, Unpublish: false, "Delete…": true },
    ],
  ] as const)("offers what a %s post allows", async (status, disabled) => {
    await open(fakeApi({ status }));

    await openMenu();

    for (const [name, off] of Object.entries(disabled)) {
      expect(item(name).getAttribute("aria-disabled") === "true").toBe(off);
    }
  });

  it("unpublishes only after a confirmation, then refreshes", async () => {
    const api = fakeApi(published as Partial<Post>);
    await open(api);
    await choose("Unpublish");
    await confirm("Cancel");
    expect(calls(api, "POST /api/admin/content/7/unpublish")).toBe(0);

    await choose("Unpublish");
    await confirm("Unpublish");

    expect(screen.getByText("Draft")).toBeTruthy();
    expect(refreshPublicContent).toHaveBeenCalledExactlyOnceWith("posts");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("says that readers may still see an unpublished post", async () => {
    await open(fakeApi(published as Partial<Post>));
    refreshPublicContent.mockRejectedValueOnce(new Error("offline"));

    await choose("Unpublish");
    await confirm("Unpublish");

    expect(alertText()).toContain("Unpublished, but readers may see");
  });

  it("discards after a confirmation and loads the published text", async () => {
    const api = fakeApi(published as Partial<Post>);
    await open(api);
    type("Title", "Unwanted");

    await choose("Discard changes");
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "You cannot undo this.",
    );
    await confirm("Discard changes");

    expect(field("Title").value).toBe("As published");
    expect(closingWarns()).toBe(false);
    await pass(2_000);
    expect(alertText()).toBe("");
  });

  it("says that deleting a post takes its comments and likes along", async () => {
    await open(fakeApi());

    await choose("Delete…");

    expect(screen.getByRole("alertdialog").textContent).toContain(
      "It is removed for good, with its comments and likes. You cannot undo this.",
    );
  });

  it("deletes after a confirmation and goes back to the list", async () => {
    const api = fakeApi();
    await open(api);

    await choose("Delete…");
    expect(api.deleted).toBe(false);
    await confirm("Delete");

    expect(api.deleted).toBe(true);
    expect(replace).toHaveBeenCalledExactlyOnceWith("/admin/posts");
    expect(refreshPublicContent).not.toHaveBeenCalled();
  });

  const alerts = () =>
    screen
      .queryAllByRole("alert")
      .map((alert) => alert.textContent)
      .join(" ");

  it("finishes an unpublish whose answer was lost when tried again", async () => {
    const api = fakeApi(published as Partial<Post>);
    await open(api);
    api.lostAnswers = 1;
    await choose("Unpublish");
    await confirm("Unpublish");
    expect(alerts()).toContain("Could not unpublish.");

    await choose("Unpublish");
    await confirm("Unpublish");

    expect(screen.getByText("Draft")).toBeTruthy();
    expect(refreshPublicContent).toHaveBeenCalledExactlyOnceWith("posts");
    expect(alerts()).toBe("");
  });

  async function openWithFailingSaves(stored: Partial<Post>) {
    const api = fakeApi(stored);
    await open(api);
    api.savesFail = true;
    type("Title", "Unsaved");
    return api;
  }

  it("unpublishes although the changes cannot be saved", async () => {
    await openWithFailingSaves(published as Partial<Post>);

    await choose("Unpublish");
    await confirm("Unpublish");

    expect(screen.getByText("Draft")).toBeTruthy();
    expect(refreshPublicContent).toHaveBeenCalledExactlyOnceWith("posts");
    expect(field("Title").value).toBe("Unsaved");
  });

  it("discards text that cannot be saved, and does not send it again", async () => {
    const api = await openWithFailingSaves(published as Partial<Post>);

    await choose("Discard changes");
    await confirm("Discard changes");
    const attempts = api.sent.length;
    await pass(60_000);

    expect(field("Title").value).toBe("As published");
    expect(api.sent).toHaveLength(attempts);
    expect(alerts()).toBe("");
    expect(closingWarns()).toBe(false);
    api.savesFail = false;
    type("Title", "Next");
    await pass(2_000);
    expect(api.saved).toMatchObject([{ title: "Next" }]);
  });

  it("saves again after discarding text the stored post had moved past", async () => {
    const api = fakeApi(published as Partial<Post>);
    await open(api);
    api.post = { ...api.post, revision: 2 };
    type("Title", "Mine");
    await pass(2_000);

    await choose("Discard changes");
    await confirm("Discard changes");
    type("Title", "Next");
    await pass(2_000);

    expect(api.saved).toMatchObject([{ title: "Next" }]);
    expect(alerts()).toBe("");
  });

  it("deletes although the changes cannot be saved", async () => {
    const api = await openWithFailingSaves({});

    await choose("Delete…");
    await confirm("Delete");

    expect(api.deleted).toBe(true);
    expect(replace).toHaveBeenCalledExactlyOnceWith("/admin/posts");
    expect(closingWarns()).toBe(false);
  });

  it("says that nothing was published when the changes cannot be saved", async () => {
    await openWithFailingSaves({});

    await press("Publish");

    expect(alerts()).toContain(
      "Not published, because the changes could not be saved.",
    );
  });

  it("says that an action was not sent when saving finds the lock gone", async () => {
    const api = fakeApi(published as Partial<Post>);
    await open(api);
    type("Title", "Mine");
    api.holder = "other-tab";

    await choose("Unpublish");
    await confirm("Unpublish");

    expect(alerts()).toContain("Not unpublished,");
    expect(calls(api, "POST /api/admin/content/7/unpublish")).toBe(0);
  });

  it("does not autosave while an action runs", async () => {
    const api = await openWithFailingSaves(published as Partial<Post>);
    const respond = api.fetch.getMockImplementation()!;
    api.fetch.mockImplementation((url, init) =>
      url.endsWith("/discard") ? new Promise(() => {}) : respond(url, init),
    );

    await choose("Discard changes");
    await confirm("Discard changes");
    const attempts = api.sent.length;
    await pass(60_000);

    expect(api.sent).toHaveLength(attempts);
  });

  it("shows that Retry is running", async () => {
    await open(fakeApi());
    refreshPublicContent.mockRejectedValueOnce(new Error("offline"));
    await press("Publish");
    let answer = () => {};
    refreshPublicContent.mockImplementationOnce(
      () => new Promise<void>((resolve) => (answer = resolve)),
    );

    await press("Retry");
    expect(button("Retrying…").disabled).toBe(true);

    answer();
    await pass();
    expect(alerts()).toBe("");
  });

  it("does not focus a refused field again on return to the editor", async () => {
    const api = fakeApi();
    const app = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <PostEditor post={api.post} />
      </Activity>
    );
    const view = render(app("visible"));
    await pass();
    api.refusal = {
      status: 422,
      code: "publish_invalid",
      errors: [{ field: "title", message: "Must not be blank" }],
    };
    await press("Publish");
    field("Title").blur();

    view.rerender(app("hidden"));
    await pass();
    view.rerender(app("visible"));
    await pass();

    expect(document.activeElement).not.toBe(field("Title"));
  });
});

describe("PostEditor with a request that hangs", () => {
  const publishButton = () =>
    screen.getByRole<HTMLButtonElement>("button", { name: /^Publish/ });

  it("gives up a hung save, so that Publish fails and the editor is usable", async () => {
    const api = fakeApi();
    await open(api);
    api.hung.add(DRAFT);
    type("Title", "Kept");
    await pass(2000);

    fireEvent.click(publishButton());
    await pass(15_000);

    const alerts = screen
      .getAllByRole("alert")
      .map((alert) => alert.textContent);
    expect(alerts).toContain(
      "Not published, because the changes could not be saved.",
    );
    expect(field("Title").readOnly).toBe(false);
    expect(publishButton().disabled).toBe(false);

    api.hung.clear();
    await pass(30_000);
    expect(api.post.title).toBe("Kept");
  });

  it("gives up a hung publish", async () => {
    const api = fakeApi();
    await open(api);
    api.hung.add("POST /api/admin/content/7/publish");

    fireEvent.click(publishButton());
    await pass(15_000);

    expect(alertText()).toBe("Could not publish. Try again.");
    expect(publishButton().disabled).toBe(false);
  });

  it.each([`POST ${LOCK}`, "GET /api/admin/posts/7"])(
    "offers another try when %s hangs while opening",
    async (request) => {
      const api = fakeApi();
      api.hung.add(request);
      await open(api);

      await pass(15_000);

      expect(alertText()).toContain("Could not open this post for editing.");
    },
  );

  it("gives up a hung refresh, so that Retry sends a new request at once", async () => {
    const actual = await vi.importActual<
      typeof import("@/lib/admin/refresh-public-content")
    >("@/lib/admin/refresh-public-content");
    refreshPublicContent.mockImplementation(actual.refreshPublicContent);
    const api = fakeApi();
    api.hung.add(REFRESH);
    await open(api);

    fireEvent.click(publishButton());
    await pass(15_000);

    expect(alertText()).toContain("readers may see the old version");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await pass();
    // The second request leaves while nothing has answered the first.
    expect(calls(api, REFRESH)).toBe(2);
  });
});

describe("PostEditor when a newer stored copy replaces unsaved text", () => {
  const writeText = vi.fn();
  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
  });

  const app = (api: ReturnType<typeof fakeApi>, mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <PostEditor post={api.post} />
    </Activity>
  );
  const storeElsewhere = (api: ReturnType<typeof fakeApi>) => {
    api.post = { ...api.post, title: "Theirs", revision: 2 };
  };
  const copyReplaced = async (name: string) => {
    fireEvent.click(screen.getByRole("button", { name: `Copy ${name}` }));
    await pass();
    return writeText.mock.lastCall?.[0];
  };
  const notice = () => screen.queryByText("Unsaved text was replaced.");

  it("says so on return to the page and lets the text be copied", async () => {
    const api = fakeApi();
    const view = render(app(api, "visible"));
    await pass();
    api.savesFail = true;
    type("Title", "Mine");
    await typeBody("My body");
    view.rerender(app(api, "hidden"));
    await pass();
    storeElsewhere(api);

    view.rerender(app(api, "visible"));
    await pass();

    expect(field("Title").value).toBe("Theirs");
    expect(notice()).not.toBeNull();
    expect(await copyReplaced("title")).toBe("Mine");
    expect(await copyReplaced("body")).toBe("My body");

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(notice()).toBeNull();
  });

  it("says so when the lock is taken over", async () => {
    const api = fakeApi();
    await open(api);
    type("Title", "Mine");
    api.holder = "other-tab";
    await pass(2_000);
    storeElsewhere(api);

    fireEvent.click(screen.getByRole("button", { name: "Take over" }));
    await pass();

    expect(field("Title").value).toBe("Theirs");
    expect(await copyReplaced("title")).toBe("Mine");
  });

  it("says so when a publish elsewhere replaces an unsaved slug", async () => {
    const api = fakeApi();
    const view = render(app(api, "visible"));
    await pass();
    api.savesFail = true;
    type("Slug", "mine");
    view.rerender(app(api, "hidden"));
    await pass();
    // A publish fixes the slug without raising the revision.
    api.post = {
      ...api.post,
      slug: "theirs",
      status: "published",
      slugFixed: true,
    };

    view.rerender(app(api, "visible"));
    await pass();

    expect(field("Slug").value).toBe("theirs");
    expect(notice()).not.toBeNull();
    expect(await copyReplaced("slug")).toBe("mine");
  });

  it("says nothing when no unsaved text is replaced", async () => {
    const api = fakeApi();
    await open(api);
    api.holder = "other-tab";
    await pass(30_000);
    storeElsewhere(api);

    fireEvent.click(screen.getByRole("button", { name: "Take over" }));
    await pass();

    expect(field("Title").value).toBe("Theirs");
    expect(notice()).toBeNull();
  });
});
