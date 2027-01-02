import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The unsent text of one comment box (a new comment, the reply to a comment, or
 * the edit of one), kept in the browser tab so that a reload
 * or a new sign-in does not lose it. A null draft was never started or has been
 * posted or discarded; on the server it always reads as null.
 */
export function useCommentDraft(
  slug: string,
  box: number | "new" | `edit-${number}` = "new",
) {
  const key = `comment-draft:${slug}:${box}`;
  const draft = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(key),
    () => null,
  );

  function setDraft(text: string | null) {
    if (text === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, text);
    listeners.forEach((listener) => listener());
  }

  return [draft, setDraft] as const;
}
