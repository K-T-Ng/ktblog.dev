import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type ContentType,
  useContentEditor,
} from "@/lib/admin/use-content-editor";
import type { components } from "@/lib/api/schema";
import { ContentEditorFrame } from "./content-editor-frame";

vi.mock("@/lib/admin/refresh-public-content", () => ({
  refreshPublicContent: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

// About holds nested arrays, which every answer of the API builds anew.
type About = components["schemas"]["AdminAboutResponse"];
type Fields = Pick<About, "introduction" | "stack">;

const ABOUT: ContentType<About, Fields, null> = {
  noun: "page",
  list: { href: "/admin/posts", label: "Posts" },
  refreshes: "about",
  unpublishWarning: "",
  url: () => "/api/admin/about",
  fieldsOf: ({ introduction, stack }) => ({ introduction, stack }),
  extraOf: () => null,
  change: ({ fields, extra }, name, value) => ({
    fields: { ...fields, [name]: value },
    extra,
    changed: [name],
  }),
  merge: (draft) => draft,
  published: (extra) => extra,
};

function AboutEditor({ about }: { about: About }) {
  const editor = useContentEditor(ABOUT, about);
  return (
    <ContentEditorFrame editor={editor} title="About" howToKeepText="">
      <input aria-label="Introduction" {...editor.fieldProps("introduction")} />
      <button
        onClick={() =>
          editor.change("stack", [{ name: "Web", items: ["React"] }])
        }
      >
        Set stack
      </button>
    </ContentEditorFrame>
  );
}

const about: About = {
  id: 3,
  introduction: "",
  stack: [],
  revision: 1,
  status: "draft",
  changedAt: "2026-12-22T10:00:00Z",
};

// Stores the first save and loses its answer.
function fakeApi() {
  const api = {
    stored: about,
    holder: null as string | null,
    issued: 0,
    fetch: async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const token = new Headers(init.headers).get("X-Edit-Lock");
      if (method === "GET") return Response.json(api.stored);
      if (url.endsWith("/lock") && method === "POST") {
        api.holder = `token-${++api.issued}`;
        return Response.json({ token: api.holder, expiresAt: "" });
      }
      if (token !== api.holder) {
        return Response.json({ code: "edit_lock_lost" }, { status: 409 });
      }
      const sent = JSON.parse(String(init.body));
      api.stored = { ...api.stored, ...sent, revision: sent.revision + 1 };
      throw new TypeError("connection reset");
    },
  };
  vi.stubGlobal("fetch", api.fetch);
  return api;
}

const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  document.cookie = "XSRF-TOKEN=csrf";
});
afterEach(() => {
  vi.useRealTimers();
});

describe("useContentEditor", () => {
  it("knows its own save of array fields after the answer was lost", async () => {
    const api = fakeApi();
    render(<AboutEditor about={about} />);
    await pass();
    const introduction = () =>
      screen.getByRole<HTMLInputElement>("textbox", { name: "Introduction" });

    fireEvent.click(screen.getByRole("button", { name: "Set stack" }));
    await pass(2_000);
    fireEvent.change(introduction(), { target: { value: "Newer text" } });
    api.holder = "another tab";
    await pass(2_000);
    fireEvent.click(screen.getByRole("button", { name: "Take over" }));
    await pass();

    expect(introduction().value).toBe("Newer text");
  });
});
