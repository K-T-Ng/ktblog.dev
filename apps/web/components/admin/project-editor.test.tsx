import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { components } from "@/lib/api/schema";
import { ProjectEditor } from "./project-editor";

const { refreshPublicContent, replace } = vi.hoisted(() => ({
  refreshPublicContent: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("@/lib/admin/refresh-public-content", () => ({ refreshPublicContent }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn() }),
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
    published: [] as unknown[],
    // What the next publish is refused with.
    errors: null as null | { field: string; message: string }[],
    deleted: false,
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
      if (url === "/api/admin/content/8/publish") {
        if (api.errors) {
          return Response.json(
            { code: "publish_invalid", errors: api.errors },
            { status: 422 },
          );
        }
        api.published.push(body);
        api.project = { ...api.project, status: "published" };
        return Response.json({ status: "published" });
      }
      if (url === "/api/admin/content/8/unpublish") {
        api.project = { ...api.project, status: "draft" };
        return Response.json({ status: "draft" });
      }
      if (url === "/api/admin/content/8/discard") {
        const revision = api.project.revision + 1;
        api.project = {
          ...api.project,
          name: "As published",
          links: ["https://published.example"],
          status: "published",
          revision,
        };
        return Response.json({ revision, status: "published" });
      }
      if (url === "/api/admin/content/8" && method === "DELETE") {
        api.deleted = true;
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
  refreshPublicContent.mockReset();
  replace.mockReset();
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
});

describe("ProjectEditor publishing", () => {
  const press = async (name: string) => {
    click(name);
    await pass();
  };
  const choose = async (name: string) => {
    await press("More actions");
    fireEvent.click(screen.getByRole("menuitem", { name }));
    await pass();
  };
  const confirm = async (name: string) => {
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name }),
    );
    await pass();
  };

  it("saves pending changes and then publishes the revision on screen", async () => {
    const api = fakeApi();
    await open(api);
    type("Name", "Notes");

    await press("Publish");

    expect(api.saved).toMatchObject([{ revision: 1, name: "Notes" }]);
    expect(api.published).toEqual([{ revision: 2 }]);
    expect(screen.getByText("Published")).toBeTruthy();
    expect(refreshPublicContent).toHaveBeenCalledExactlyOnceWith("projects");
  });

  const described = (element: HTMLElement) =>
    element
      .getAttribute("aria-describedby")
      ?.split(" ")
      .map((id) => document.getElementById(id)?.textContent);
  const invalid = (name: string) => box(name).getAttribute("aria-invalid");
  const refusal = (...fields: string[]) =>
    fields.map((field) => ({ field, message: `Bad ${field}` }));

  it("shows publish errors at their fields and focuses the first", async () => {
    const api = fakeApi();
    await open(api);
    api.errors = refusal("description", "name", "summary");

    await press("Publish");

    for (const name of ["Name", "Summary"]) {
      expect(invalid(name)).toBe("true");
      expect(described(box(name))).toEqual([`Bad ${name.toLowerCase()}`]);
    }
    expect(described(box("Description"))).toEqual([
      "Bad description",
      "Plain text.",
    ]);
    expect(document.activeElement).toBe(box("Name"));
    expect(refreshPublicContent).not.toHaveBeenCalled();

    type("Name", "Notes");

    expect(invalid("Name")).toBeNull();
    expect(invalid("Summary")).toBe("true");
  });

  it("marks the refused links, counting only the stored ones", async () => {
    const api = fakeApi({ links: ["https://a.example", "ftp://b", "c"] });
    await open(api);
    click("Remove link 1");
    click("Add link");
    // An empty field, which is not stored, ahead of the refused links.
    type("Link 3", "c");
    type("Link 2", "ftp://b");
    type("Link 1", "");
    await pass(2_000);
    api.errors = refusal("links[0]", "links[1]");

    await press("Publish");

    expect(invalid("Link 1")).toBeNull();
    expect(described(box("Link 2"))).toEqual(["Bad links[0]"]);
    expect(described(box("Link 3"))).toEqual(["Bad links[1]"]);
    expect(document.activeElement).toBe(box("Link 2"));

    // A new empty field changes nothing that was refused.
    click("Add link");
    expect(invalid("Link 2")).toBe("true");

    type("Link 2", "https://b.example");

    expect(invalid("Link 2")).toBeNull();
    expect(invalid("Link 3")).toBe("true");
  });

  it("unpublishes after a confirmation that speaks of projects", async () => {
    await open(fakeApi({ status: "published" }));

    await choose("Unpublish");
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "It leaves the public projects page at once. Your text is kept.",
    );
    await confirm("Unpublish");

    expect(screen.getByText("Draft")).toBeTruthy();
    expect(refreshPublicContent).toHaveBeenCalledExactlyOnceWith("projects");
  });

  it("discards changes and loads the published project", async () => {
    const api = fakeApi({ status: "published_with_changes" });
    await open(api);
    click("Add link");

    await choose("Discard changes");
    await confirm("Discard changes");

    expect(box("Name").value).toBe("As published");
    expect(box("Link 1").value).toBe("https://published.example");
    expect(screen.queryByRole("textbox", { name: "Link 2" })).toBeNull();
    await pass(2_000);
    expect(api.saved).toEqual([]);
  });

  it("deletes a draft and goes back to the projects list", async () => {
    const api = fakeApi();
    await open(api);

    await choose("Delete…");
    await confirm("Delete");

    expect(api.deleted).toBe(true);
    expect(replace).toHaveBeenCalledExactlyOnceWith("/admin/projects");
  });

  it("offers Retry when the public pages could not be refreshed", async () => {
    await open(fakeApi());
    refreshPublicContent.mockRejectedValueOnce(new Error("offline"));

    await press("Publish");

    expect(screen.getByRole("alert").textContent).toContain(
      "Published, but readers may see the old version for up to 5 minutes.",
    );
    await press("Retry");
    expect(refreshPublicContent).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
