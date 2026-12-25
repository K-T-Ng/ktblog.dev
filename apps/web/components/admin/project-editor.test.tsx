import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { components } from "@/lib/api/schema";
import { ProjectEditor } from "./project-editor";

vi.mock("@/app/admin/actions", () => ({ refreshPublicContent: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

type Project = components["schemas"]["AdminProjectResponse"];

const draft: Project = {
  id: 8,
  name: "",
  summary: "",
  description: "",
  techTags: [],
  links: [],
  revision: 1,
  status: "draft",
  changedAt: "2026-12-22T10:00:00Z",
};

// Behaves like the API: one lock token at a time, saves guarded by it.
function fakeApi(stored: Partial<Project> = {}) {
  const api = {
    project: { ...draft, ...stored },
    holder: null as string | null,
    issued: 0,
    saved: [] as unknown[],
    fetch: async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const token = new Headers(init.headers).get("X-Edit-Lock");
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      if (url === "/api/admin/projects/8") return Response.json(api.project);
      if (url === "/api/admin/content/8/lock" && method === "POST") {
        if (api.holder && !body.takeOver) {
          return Response.json({ code: "edit_lock_held" }, { status: 409 });
        }
        api.holder = `token-${++api.issued}`;
        return Response.json({ token: api.holder, expiresAt: "" });
      }
      if (url === "/api/admin/projects/8/draft") {
        if (token !== api.holder) {
          return Response.json({ code: "edit_lock_lost" }, { status: 409 });
        }
        api.saved.push(body);
        api.project = { ...api.project, ...body, revision: body.revision + 1 };
        const { revision, status } = api.project;
        return Response.json({ revision, status });
      }
      return new Response(null, { status: 204 });
    },
  };
  vi.stubGlobal("fetch", api.fetch);
  return api;
}

const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

async function open(api: ReturnType<typeof fakeApi>) {
  const view = render(<ProjectEditor project={api.project} />);
  await pass();
  return view;
}

const box = (name: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name });
const type = (name: string, value: string) =>
  fireEvent.change(box(name), { target: { value } });
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const addTag = (value: string) => {
  type("Add tech tag", value);
  fireEvent.keyDown(box("Add tech tag"), { key: "Enter" });
};
const preview = () => within(screen.getByRole("region", { name: "Preview" }));
const tags = () =>
  preview()
    .queryAllByRole("listitem")
    .map((item) => item.textContent);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(window, "addEventListener");
  document.cookie = "XSRF-TOKEN=csrf";
});
afterEach(() => {
  vi.useRealTimers();
  // A leave warning outlives its editor while text is unsaved; drop it here.
  for (const [type, listener] of vi.mocked(window.addEventListener).mock
    .calls) {
    if (type === "beforeunload") window.removeEventListener(type, listener);
  }
});

describe("ProjectEditor", () => {
  it("shows the card as it is typed and saves the draft by itself", async () => {
    const api = fakeApi();
    await open(api);
    expect(preview().getByRole("heading").textContent).toBe("Untitled");

    type("Name", "Deploy notes CLI");
    type("Summary", "Release notes from pull requests.");
    type("Description", "Reads the merge commits.");
    addTag(" Kotlin ");
    click("Add link");
    type("Link 1", "https://github.com/K-T-Ng/notes");

    expect(preview().getByRole("heading").textContent).toBe("Deploy notes CLI");
    expect(
      preview().getByText("Release notes from pull requests."),
    ).toBeTruthy();
    expect(preview().getByText("Reads the merge commits.")).toBeTruthy();
    expect(tags()).toEqual(["Kotlin"]);
    expect(preview().getByRole("link", { name: "github.com" })).toBeTruthy();

    await pass(2_000);
    expect(api.saved).toEqual([
      {
        revision: 1,
        name: "Deploy notes CLI",
        summary: "Release notes from pull requests.",
        description: "Reads the merge commits.",
        techTags: ["Kotlin"],
        links: ["https://github.com/K-T-Ng/notes"],
      },
    ]);
  });

  it("shows the saved draft again after a reload", async () => {
    const api = fakeApi();
    const view = await open(api);
    type("Name", "Kept");
    addTag("Kotlin");
    await pass(2_000);
    view.unmount();

    await open(api);

    expect(box("Name").value).toBe("Kept");
    expect(tags()).toEqual(["Kotlin"]);
  });

  it("adds each tag once, removes tags and takes text left in the field", async () => {
    await open(fakeApi({ techTags: ["Kotlin"] }));

    addTag("Kotlin");
    addTag("   ");
    type("Add tech tag", "Caddy");
    fireEvent.blur(box("Add tech tag"));
    expect(tags()).toEqual(["Kotlin", "Caddy"]);

    click("Remove Kotlin");
    expect(tags()).toEqual(["Caddy"]);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }])(
    "saves a tag still being typed on the save shortcut %o",
    async (modifier) => {
      const api = fakeApi();
      await open(api);

      type("Add tech tag", "Caddy");
      fireEvent.keyDown(box("Add tech tag"), { key: "s", ...modifier });
      await pass();

      expect(api.saved).toMatchObject([{ techTags: ["Caddy"] }]);
      expect(box("Add tech tag").value).toBe("");
    },
  );

  it("warns before the page closes while a tag is being typed", async () => {
    await open(fakeApi());
    const closingWarns = () =>
      !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

    type("Add tech tag", "Caddy");
    expect(closingWarns()).toBe(true);

    type("Add tech tag", "");
    expect(closingWarns()).toBe(false);
  });

  it("keeps the keyboard focus in the form after a removal", async () => {
    const links = Array.from({ length: 10 }, (_, i) => `https://${i}.example`);
    await open(fakeApi({ techTags: ["Kotlin", "Caddy"], links }));

    click("Remove Kotlin");
    expect(document.activeElement).toBe(box("Add tech tag"));

    // The button that gets the focus was disabled until this removal.
    click("Remove link 10");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Add link" }),
    );
  });

  it("does not save or preview an empty link field", async () => {
    const api = fakeApi({ links: ["https://a.example"] });
    await open(api);

    click("Add link");
    await pass(2_000);
    expect(box("Link 2").value).toBe("");
    expect(api.saved).toEqual([]);

    click("Remove link 1");
    await pass(2_000);
    expect(api.saved).toMatchObject([{ links: [] }]);
    expect(preview().queryByRole("link")).toBeNull();
  });

  it("previews the same link entered twice only once", async () => {
    await open(fakeApi({ links: ["https://a.example", "https://a.example"] }));

    expect(preview().getAllByRole("link")).toHaveLength(1);
  });

  it("holds the length limits of the spec", async () => {
    const twenty = Array.from({ length: 20 }, (_, i) => `tag ${i}`);
    const ten = Array.from({ length: 10 }, (_, i) => `https://${i}.example`);
    await open(fakeApi({ techTags: twenty, links: ten }));

    expect(box("Name").maxLength).toBe(200);
    expect(box("Summary").maxLength).toBe(500);
    expect(box("Description").maxLength).toBe(2_000);
    expect(box("Add tech tag").maxLength).toBe(50);
    expect(box("Link 1").maxLength).toBe(2_048);
    expect(box("Add tech tag").readOnly).toBe(true);
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Add link" })
        .disabled,
    ).toBe(true);
  });

  it("is read-only while held elsewhere, until taken over", async () => {
    const api = fakeApi({ techTags: ["Kotlin"], links: ["https://a.example"] });
    api.holder = "another tab";
    await open(api);
    await pass(1_000);

    for (const name of ["Name", "Summary", "Description", "Link 1"]) {
      expect(box(name).readOnly).toBe(true);
    }
    expect(box("Add tech tag").readOnly).toBe(true);
    for (const name of ["Add tech tag", "Link 1"]) {
      expect(box(name).className).toContain("read-only:text-muted-foreground");
    }
    for (const name of ["Remove Kotlin", "Remove link 1", "Add link"]) {
      expect(
        screen.getByRole<HTMLButtonElement>("button", { name }).disabled,
      ).toBe(true);
    }

    click("Take over");
    await pass();
    expect(box("Name").readOnly).toBe(false);
  });

  it("does not point to a copy button when editing moved elsewhere", async () => {
    const api = fakeApi();
    await open(api);

    api.holder = "another tab";
    type("Name", "Unsaved");
    await pass(2_000);

    const banner = screen.getByRole("alert");
    expect(banner.textContent).toContain("copy any unsaved text");
    expect(banner.textContent).not.toContain("copy button");
    expect(box("Name").value).toBe("Unsaved");
  });

  it("offers no publishing actions yet", async () => {
    await open(fakeApi());

    expect(screen.queryByRole("button", { name: "Publish" })).toBeNull();
    expect(screen.queryByRole("button", { name: "More actions" })).toBeNull();
  });
});
