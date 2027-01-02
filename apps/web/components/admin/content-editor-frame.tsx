import Link from "next/link";

import type { useContentEditor } from "@/lib/admin/use-content-editor";
import { LockBanner } from "./lock-banner";
import { PostActions } from "./post-actions";
import { PostStatus } from "./post-status";
import { PublicationNotices } from "./publication-notices";
import { ReplacedTextNotice } from "./replaced-text-notice";
import { SignInBanner } from "./sign-in-banner";

type Editor = ReturnType<typeof useContentEditor>;

function saveState({ lock, autosave, dirty }: FlowState) {
  if (lock.state === "held_elsewhere" || lock.state === "lost") {
    return "Read-only";
  }
  if (autosave.saving) return "Saving…";
  if (autosave.failure) {
    return autosave.failure === "retry" && !lock.signedOut
      ? "Save failed, retrying…"
      : "Save failed";
  }
  if (dirty) return "Unsaved changes";
  return autosave.savedAt ? `Saved ${autosave.savedAt}` : "";
}

type FlowState = Pick<
  Editor,
  | "noun"
  | "name"
  | "list"
  | "unpublishWarning"
  | "deleteWarning"
  | "status"
  | "dirty"
  | "lock"
  | "editing"
  | "autosave"
  | "publication"
  | "publish"
  | "runConfirmed"
  | "replaced"
  | "dismissReplaced"
>;

/** The top bar and banners around the fields of a content editor. */
export function ContentEditorFrame({
  editor,
  title,
  howToKeepText,
  children,
}: {
  editor: FlowState;
  title: string;
  /** What a tab that lost the lock can do about unsaved text. */
  howToKeepText: string;
  children: React.ReactNode;
}) {
  const { noun, name, list, status, lock, editing, autosave, publication } =
    editor;
  const { unpublishWarning, deleteWarning } = editor;
  return (
    <>
      <h1 className="sr-only">{title || "Untitled"}</h1>
      <div className="bg-background sticky top-[93px] z-20 -mx-4 mb-4 flex flex-wrap items-center gap-3 border-b px-4 py-3 sm:top-16">
        {list ? (
          <Link
            href={list.href}
            className="text-muted-foreground hover:text-foreground font-mono text-sm"
          >
            ← {list.label}
          </Link>
        ) : (
          <span className="text-muted-foreground font-mono text-sm">
            ~/admin/{noun}
          </span>
        )}
        <PostStatus status={status} />
        <span
          aria-live="polite"
          className="text-muted-foreground ml-auto font-mono text-xs"
        >
          {saveState(editor)}
        </span>
        <PostActions
          status={status}
          disabled={!editing || lock.signedOut}
          pending={publication.pending}
          unpublishWarning={unpublishWarning}
          deleteWarning={deleteWarning}
          onPublish={editor.publish}
          onConfirmed={editor.runConfirmed}
        />
      </div>
      {/* With the sign-in expired, that is why the item did not open. */}
      {lock.signedOut && lock.state === "failed" ? null : (
        <LockBanner
          noun={name}
          state={lock.state}
          howToKeepText={howToKeepText}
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
            ? `Could not save: the stored ${name} has changed since this tab loaded it. Copy any text you want to keep, then reload the page.`
            : "Could not save. Your text is still here and will be sent again; press Ctrl/Cmd+S to try now."}
        </p>
      ) : null}
      <ReplacedTextNotice
        replaced={editor.replaced}
        onDismiss={editor.dismissReplaced}
      />
      <PublicationNotices publication={publication} />
      {children}
    </>
  );
}

/** The publish error of one field; `fieldProps` points at it. */
export function FieldError({
  id,
  message,
}: {
  id: string;
  message: string | undefined;
}) {
  return message ? (
    <p id={id} className="text-destructive text-sm">
      {message}
    </p>
  ) : null;
}
