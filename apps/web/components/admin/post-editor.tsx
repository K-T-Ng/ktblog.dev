"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import { PostStatus } from "@/components/admin/post-status";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { slugFromTitle } from "@/lib/admin/slug";
import {
  lockHeader,
  problemCode,
  useEditLock,
} from "@/lib/admin/use-edit-lock";
import { apiMutation } from "@/lib/api/mutation";
import type { components } from "@/lib/api/schema";
import { LockBanner } from "./lock-banner";

type Post = components["schemas"]["AdminPostResponse"];
type Fields = Pick<
  components["schemas"]["SavePostDraftRequest"],
  "title" | "slug" | "summary" | "body"
>;

function copyOf(post: Post) {
  const { title, slug, summary, body, revision, status, slugFixed } = post;
  const fields: Fields = { title, slug, summary, body };
  return {
    fields,
    saved: fields,
    revision,
    status,
    slugFixed,
    // A slug that differs from what the title suggests was typed by hand.
    slugFollows: slug === slugFromTitle(title),
  };
}

type Copy = ReturnType<typeof copyOf>;

const isDirty = ({ fields, saved }: Copy) =>
  (Object.keys(fields) as (keyof Fields)[]).some(
    (name) => fields[name] !== saved[name],
  );

const readOnlyStyle = "read-only:bg-muted read-only:text-muted-foreground";

export function PostEditor({ post }: { post: Post }) {
  const [copy, setCopy] = useState(() => copyOf(post));
  // What a save reads: it goes on after the render that started it.
  const latest = useRef(copy);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  // "conflict": the stored copy moved on, so no retry of this one can succeed.
  const [failure, setFailure] = useState<"retry" | "conflict" | null>(null);
  const saveRunning = useRef(false);
  const saveRequested = useRef(false);

  const update = useCallback((change: (current: Copy) => Copy) => {
    latest.current = change(latest.current);
    setCopy(latest.current);
  }, []);

  const loadCopy = useCallback(
    async (isStale: () => boolean) => {
      const response = await fetch(`/api/admin/posts/${post.id}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(`GET /api/admin/posts answered ${response.status}`);
      }
      const stored: Post = await response.json();
      if (isStale()) return;
      // A failure of an earlier turn at editing says nothing about this one.
      setFailure(null);
      // At the same revision, unsaved text of this tab still applies to it.
      update((current) => {
        if (stored.revision !== current.revision) return copyOf(stored);
        const { status, slugFixed } = stored;
        // A publish elsewhere fixes the slug without raising the revision.
        const fields = slugFixed
          ? { ...current.fields, slug: stored.slug }
          : current.fields;
        return { ...current, fields, status, slugFixed };
      });
    },
    [post.id, update],
  );

  const lock = useEditLock(post.id, loadCopy);
  const editing = lock.state === "editing";

  async function saveOnce() {
    const token = lock.heldToken();
    if (!token || !isDirty(latest.current)) return;
    const { fields, revision } = latest.current;
    setSaving(true);
    setFailure(null);
    try {
      const response = await apiMutation(`/api/admin/posts/${post.id}/draft`, {
        method: "PUT",
        headers: lockHeader(token),
        body: { revision, ...fields },
      });
      const code = await problemCode(response);
      if (code === "edit_lock_lost") {
        lock.lose(token);
      } else if (!response.ok) {
        setFailure(code === "revision_conflict" ? "conflict" : "retry");
      } else {
        const draft: components["schemas"]["SavedDraftResponse"] =
          await response.json();
        update((current) => ({ ...current, ...draft, saved: fields }));
        setSavedAt(
          new Date().toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
      }
    } catch {
      setFailure("retry");
    } finally {
      setSaving(false);
    }
  }

  // One save runs at a time; what is asked for meanwhile goes into the next.
  async function save() {
    if (saveRunning.current) {
      saveRequested.current = true;
      return;
    }
    saveRunning.current = true;
    do {
      saveRequested.current = false;
      await saveOnce();
    } while (saveRequested.current);
    saveRunning.current = false;
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    if (event.key.toLowerCase() !== "s") return;
    // Never the browser's "save page" dialog, also while read-only.
    event.preventDefault();
    if (editing) void save();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  function change(name: keyof Fields, value: string) {
    update((current) => {
      const fields = { ...current.fields, [name]: value };
      const slugFollows = current.slugFollows && name !== "slug";
      if (name === "title" && slugFollows && !current.slugFixed) {
        fields.slug = slugFromTitle(value);
      }
      return { ...current, fields, slugFollows };
    });
  }

  function saveState() {
    if (lock.state === "held_elsewhere" || lock.state === "lost") {
      return "Read-only";
    }
    if (saving) return "Saving…";
    if (failure) return "Save failed";
    if (isDirty(copy)) return "Unsaved changes";
    return savedAt ? `Saved ${savedAt}` : "";
  }

  const fieldProps = (name: keyof Fields) => ({
    id: `post-${name}`,
    value: copy.fields[name],
    readOnly: !editing,
    className: readOnlyStyle,
    onChange: (event: { target: { value: string } }) =>
      change(name, event.target.value),
  });
  const slugHint = copy.slugFixed
    ? "Fixed since the first publish."
    : copy.slugFollows
      ? "Follows the title until you change it."
      : null;

  return (
    <>
      <h1 className="sr-only">{copy.fields.title || "Untitled"}</h1>
      <div className="bg-background sticky top-[93px] z-20 -mx-4 mb-4 flex flex-wrap items-center gap-3 border-b px-4 py-3 sm:top-16">
        <Link
          href="/admin/posts"
          className="text-muted-foreground hover:text-foreground font-mono text-sm"
        >
          ← Posts
        </Link>
        <PostStatus status={copy.status} />
        <span
          aria-live="polite"
          className="text-muted-foreground ml-auto font-mono text-xs"
        >
          {saveState()}
        </span>
      </div>
      <LockBanner
        state={lock.state}
        onTakeOver={lock.takeOver}
        onTryAgain={lock.tryAgain}
      />
      {failure && editing ? (
        <p role="alert" className="text-destructive mb-4 text-sm">
          {failure === "conflict"
            ? "Could not save: the stored post has changed since this tab loaded it. Copy any text you want to keep, then reload the page."
            : "Could not save. Your text is still here; press Ctrl/Cmd+S to try again."}
        </p>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="post-title">Title</Label>
          <Input {...fieldProps("title")} maxLength={200} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="post-slug">Slug</Label>
          <Input
            {...fieldProps("slug")}
            readOnly={!editing || copy.slugFixed}
            maxLength={200}
            aria-describedby={slugHint ? "post-slug-hint" : undefined}
          />
          {slugHint ? (
            <p id="post-slug-hint" className="text-muted-foreground text-xs">
              {slugHint}
            </p>
          ) : null}
        </div>
        <div className="space-y-1 md:col-span-2">
          <Label htmlFor="post-summary">Summary</Label>
          <Textarea {...fieldProps("summary")} maxLength={500} />
        </div>
        <div className="space-y-1 md:col-span-2">
          <Label htmlFor="post-body">Body (Markdown)</Label>
          <Textarea
            {...fieldProps("body")}
            className={`${readOnlyStyle} min-h-[60vh] font-mono`}
            maxLength={200_000}
          />
        </div>
      </div>
    </>
  );
}
