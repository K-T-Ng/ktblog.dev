"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { useAutosave, useUnconfirmed } from "@/lib/admin/use-autosave";
import { useEditLock } from "@/lib/admin/use-edit-lock";
import { usePublication } from "@/lib/admin/use-publication";
import type { components } from "@/lib/api/schema";
import { LockBanner } from "./lock-banner";
import { MarkdownField } from "./markdown-field";
import { type Confirmed, PostActions } from "./post-actions";
import { PublicationNotices } from "./publication-notices";
import { SignInBanner } from "./sign-in-banner";

type Post = components["schemas"]["AdminPostResponse"];
type Payload = components["schemas"]["SavePostDraftRequest"];
type Fields = Pick<Payload, "title" | "slug" | "summary" | "body">;

const fieldsOf = ({ title, slug, summary, body }: Fields): Fields => ({
  title,
  slug,
  summary,
  body,
});

function copyOf(post: Post) {
  const { title, slug, revision, status, slugFixed } = post;
  const fields = fieldsOf(post);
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

const sameFields = (one: Fields, other: Fields) =>
  (Object.keys(one) as (keyof Fields)[]).every(
    (name) => one[name] === other[name],
  );

const isDirty = ({ fields, saved }: Copy) =>
  !sameFields(fieldsOf(fields), saved);

// As they appear on screen, which decides where focus goes.
const FIELD_ORDER: (keyof Fields)[] = ["title", "slug", "summary", "body"];

const readOnlyStyle = "read-only:bg-muted read-only:text-muted-foreground";

export function PostEditor({ post }: { post: Post }) {
  const [copy, setCopy] = useState(() => copyOf(post));
  // What a save reads: it goes on after the render that started it.
  const latest = useRef(copy);
  const unconfirmed = useUnconfirmed<Payload>();
  const router = useRouter();
  // The field to focus; a new object for each refused publish.
  const [refused, setRefused] = useState<{ field: keyof Fields } | null>(null);

  const update = useCallback((change: (current: Copy) => Copy) => {
    latest.current = change(latest.current);
    setCopy(latest.current);
  }, []);

  const fetchStored = useCallback(
    async (noteAnswer?: (answer: Response) => void): Promise<Post> => {
      const response = await fetch(`/api/admin/posts/${post.id}`, {
        cache: "no-store",
      });
      noteAnswer?.(response);
      if (!response.ok) {
        throw new Error(`GET /api/admin/posts answered ${response.status}`);
      }
      return response.json();
    },
    [post.id],
  );

  const loadCopy = useCallback(
    async (isStale: () => boolean, noteSignIn: (answer: Response) => void) => {
      const stored = await fetchStored(noteSignIn);
      if (isStale()) return;
      const sent = unconfirmed.get();
      unconfirmed.set(null);
      // At the same revision, unsaved text of this tab still applies to it.
      update((before) => {
        // A save whose answer was lost is this tab's own change, not another's.
        const wasStored =
          sent !== null &&
          stored.revision === sent.revision + 1 &&
          sameFields(fieldsOf(sent), fieldsOf(stored));
        const current = wasStored
          ? { ...before, revision: stored.revision, saved: fieldsOf(sent) }
          : before;
        if (stored.revision !== current.revision) return copyOf(stored);
        const { status, slugFixed } = stored;
        // A publish elsewhere fixes the slug without raising the revision.
        const fields = slugFixed
          ? { ...current.fields, slug: stored.slug }
          : current.fields;
        return { ...current, fields, status, slugFixed };
      });
    },
    [fetchStored, update, unconfirmed],
  );

  const nextPayload = useCallback(() => {
    const { fields, revision } = latest.current;
    return isDirty(latest.current) ? { revision, ...fields } : null;
  }, []);

  const lock = useEditLock(post.id, loadCopy);
  const editing = lock.state === "editing";

  const autosave = useAutosave({
    url: `/api/admin/posts/${post.id}/draft`,
    lock,
    changes: copy.fields,
    dirty: isDirty(copy),
    next: nextPayload,
    unconfirmed,
    onSaved: (payload, draft) =>
      update((current) => ({
        ...current,
        ...draft,
        saved: fieldsOf(payload),
      })),
  });

  const publication = usePublication<keyof Fields>({
    itemId: post.id,
    kind: "posts",
    lock,
    save: async () => {
      autosave.hold(true);
      await autosave.flush();
      return unconfirmed.get() === null && nextPayload() === null;
    },
    settle: () => autosave.hold(false),
    revision: () => latest.current.revision,
    onRefused: (errors) => {
      const field = FIELD_ORDER.find((name) => errors[name]);
      if (field) setRefused({ field });
    },
  });
  // Text typed while an action runs would not be part of it.
  const writable = editing && !publication.pending;

  // Once per refusal: effects run again on return to a page left in the app.
  const focused = useRef<object>(null);
  useEffect(() => {
    if (!refused || focused.current === refused) return;
    focused.current = refused;
    document.getElementById(`post-${refused.field}`)?.focus();
  }, [refused]);

  // Unsaved text of a discarded or deleted copy must never be sent.
  async function reloadDiscarded() {
    unconfirmed.set(null);
    const stored = await fetchStored();
    update(() => copyOf(stored));
    // With nothing left to send, this also forgets a failed save.
    await autosave.flush();
  }

  async function leaveDeleted() {
    unconfirmed.set(null);
    update((current) => ({ ...current, saved: fieldsOf(current.fields) }));
    await autosave.flush();
    router.replace("/admin/posts");
  }

  function confirmed(action: Confirmed) {
    if (action === "discard") {
      void publication.discard(reloadDiscarded);
    } else if (action === "unpublish") {
      void publication.unpublish(() =>
        update((current) => ({ ...current, status: "draft" })),
      );
    } else {
      void publication.remove(() => void leaveDeleted());
    }
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    if (event.key.toLowerCase() !== "s") return;
    // Never the browser's "save page" dialog, also while read-only.
    event.preventDefault();
    if (writable) void autosave.flush();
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
    // A change of the title can change the slug along with it.
    const movesSlug = name === "title" && copy.slugFollows && !copy.slugFixed;
    publication.clearErrors(movesSlug ? [name, "slug"] : [name]);
  }

  function saveState() {
    if (lock.state === "held_elsewhere" || lock.state === "lost") {
      return "Read-only";
    }
    if (autosave.saving) return "Saving…";
    if (autosave.failure) {
      return autosave.failure === "retry" && !lock.signedOut
        ? "Save failed, retrying…"
        : "Save failed";
    }
    if (isDirty(copy)) return "Unsaved changes";
    return autosave.savedAt ? `Saved ${autosave.savedAt}` : "";
  }

  const fieldProps = (name: keyof Fields) => ({
    id: `post-${name}`,
    value: copy.fields[name],
    readOnly: !writable,
    "aria-invalid": publication.errors[name] ? true : undefined,
    "aria-describedby": publication.errors[name]
      ? `post-${name}-error`
      : undefined,
    className: readOnlyStyle,
    onChange: (event: { target: { value: string } }) =>
      change(name, event.target.value),
  });
  const fieldError = (name: keyof Fields) =>
    publication.errors[name] ? (
      <p id={`post-${name}-error`} className="text-destructive text-sm">
        {publication.errors[name]}
      </p>
    ) : null;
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
        <PostActions
          status={copy.status}
          disabled={!editing || lock.signedOut}
          pending={publication.pending}
          onPublish={() =>
            void publication.publish(({ status }) =>
              update((current) => ({ ...current, status, slugFixed: true })),
            )
          }
          onConfirmed={confirmed}
        />
      </div>
      {/* With the sign-in expired, that is why the post did not open. */}
      {lock.signedOut && lock.state === "failed" ? null : (
        <LockBanner
          state={lock.state}
          onTakeOver={lock.takeOver}
          onTryAgain={lock.tryAgain}
        />
      )}
      {lock.signedOut ? (
        <SignInBanner onRetry={() => void autosave.resume()} />
      ) : null}
      {autosave.failure && editing && !lock.signedOut ? (
        <p role="alert" className="text-destructive mb-4 text-sm">
          {autosave.failure === "conflict"
            ? "Could not save: the stored post has changed since this tab loaded it. Copy any text you want to keep, then reload the page."
            : "Could not save. Your text is still here and will be sent again; press Ctrl/Cmd+S to try now."}
        </p>
      ) : null}
      <PublicationNotices publication={publication} />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="post-title">Title</Label>
          <Input {...fieldProps("title")} maxLength={200} />
          {fieldError("title")}
        </div>
        <div className="space-y-1">
          <Label htmlFor="post-slug">Slug</Label>
          <Input
            {...fieldProps("slug")}
            readOnly={!writable || copy.slugFixed}
            maxLength={200}
            aria-describedby={
              publication.errors.slug
                ? "post-slug-error"
                : slugHint
                  ? "post-slug-hint"
                  : undefined
            }
          />
          {fieldError("slug")}
          {slugHint ? (
            <p id="post-slug-hint" className="text-muted-foreground text-xs">
              {slugHint}
            </p>
          ) : null}
        </div>
        <div className="space-y-1 md:col-span-2">
          <Label htmlFor="post-summary">Summary</Label>
          <Textarea {...fieldProps("summary")} maxLength={500} />
          {fieldError("summary")}
        </div>
      </div>
      <MarkdownField
        id="post-body"
        label="Body (Markdown)"
        value={copy.fields.body}
        readOnly={!writable}
        error={publication.errors.body}
        maxLength={200_000}
        onChange={(body) => change("body", body)}
      />
    </>
  );
}
