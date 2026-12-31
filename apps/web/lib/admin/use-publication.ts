import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { apiMutation } from "@/lib/api/mutation";
import { problemCode, type Problem, type ProblemCode } from "@/lib/api/problem";
import type { components } from "@/lib/api/schema";
import {
  refreshPublicContent,
  type PublicContentKind,
} from "./refresh-public-content";
import { lockHeader, type EditLock } from "./use-edit-lock";

export type ContentState = components["schemas"]["ContentStateResponse"];
export type PublicationAction = "publish" | "unpublish" | "discard" | "delete";
type FieldErrors<Field extends string> = Partial<Record<Field, string>>;
type Change = "Published" | "Unpublished";

const FAILURES: Record<PublicationAction, string> = {
  publish: "Could not publish. Try again.",
  unpublish: "Could not unpublish. Try again.",
  discard: "Could not discard the changes. Try again.",
  delete: "Could not delete. Try again.",
};
const DONE: Record<PublicationAction, string> = {
  publish: "published",
  unpublish: "unpublished",
  discard: "discarded",
  delete: "deleted",
};
const notSent = (action: PublicationAction) =>
  `Not ${DONE[action]}, because the changes could not be saved.`;
// How the API answers when an earlier request, whose answer was lost, did it.
const ALREADY_DONE: Partial<Record<PublicationAction, ProblemCode>> = {
  unpublish: "action_not_allowed",
  delete: "item_not_found",
};
const CONFLICT =
  "The stored copy has changed since this tab loaded it. Copy any text you want to keep, then reload the page.";

/** The field errors a refused publish carries (spec §3.6), if it was one. */
async function refusedFields<Field extends string>(
  response: Response,
  code: ProblemCode | undefined,
): Promise<FieldErrors<Field> | null> {
  if (code === "slug_taken") {
    return {
      slug: "Another post already uses this slug.",
    } as FieldErrors<Field>;
  }
  if (code !== "publish_invalid") return null;
  const { errors }: Problem = await response.json();
  if (!errors) return null;
  return Object.fromEntries(
    errors.map(({ field, message }) => [field, message]),
  ) as FieldErrors<Field>;
}

/**
 * Publishes, unpublishes, discards and deletes the item whose lock is held,
 * and then expires what readers have cached (spec §3.2, §9.5).
 */
export function usePublication<Field extends string>({
  itemId,
  kind,
  lock,
  save,
  settle,
  revision,
  onRefused,
}: {
  itemId: number;
  kind: PublicContentKind;
  lock: EditLock;
  /**
   * Stops autosave and tries to store what is on screen. Resolves to whether
   * it is stored.
   */
  save: () => Promise<boolean>;
  /** The action is over, sent or not. */
  settle: () => void;
  revision: () => number;
  onRefused: (errors: FieldErrors<Field>) => void;
}) {
  const path = `/api/admin/content/${itemId}` as const;
  const [pending, setPending] = useState<PublicationAction | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  // The change readers may not see yet, because the refresh failed.
  const [stale, setStale] = useState<Change | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);
  const router = useRouter();

  async function refresh(change: Change) {
    setRefreshing(true);
    try {
      await refreshPublicContent(kind);
      setStale(null);
      // Or the browser's Back button shows the admin list as it was. Not after
      // a failure: a page the server cannot serve would replace the notice.
      router.refresh();
    } catch {
      setStale(change);
    } finally {
      setRefreshing(false);
    }
  }

  async function run(
    action: PublicationAction,
    send: (headers: Record<string, string>) => Promise<Response>,
    done: (response: Response) => Promise<void> | void,
  ) {
    if (busy.current) return;
    busy.current = true;
    setPending(action);
    setFailure(null);
    setErrors({});
    try {
      // Only publish sends the text; the rest must not wait for it to be stored.
      const saved = await save();
      const token = lock.heldToken();
      if (!token || (action === "publish" && !saved)) {
        setFailure(notSent(action));
        return;
      }
      const response = await send(lockHeader(token));
      lock.noteSignIn(response);
      const code = await problemCode(response);
      if (response.ok || (code && code === ALREADY_DONE[action])) {
        await done(response);
      } else if (code === "edit_lock_lost") {
        lock.lose(token);
      } else {
        const refused = await refusedFields<Field>(response, code);
        if (refused) {
          setErrors(refused);
          onRefused(refused);
        } else if (response.status !== 401) {
          // A 401 has its own banner.
          setFailure(
            code === "revision_conflict" ? CONFLICT : FAILURES[action],
          );
        }
      }
    } catch {
      setFailure(FAILURES[action]);
    } finally {
      busy.current = false;
      setPending(null);
      settle();
    }
  }

  const post = (
    name: string,
    headers: Record<string, string>,
    body?: unknown,
  ) => apiMutation(`${path}/${name}`, { method: "POST", headers, body });

  return {
    pending,
    failure,
    errors,
    stale,
    refreshing,
    clearErrors(fields: Field[]) {
      setErrors((current) => {
        const next = { ...current };
        for (const field of fields) delete next[field];
        return next;
      });
    },
    retryRefresh: () => (stale ? refresh(stale) : undefined),
    publish: (onPublished: (state: ContentState) => void) =>
      run(
        "publish",
        (headers) => post("publish", headers, { revision: revision() }),
        async (response) => {
          onPublished(await response.json());
          void refresh("Published");
        },
      ),
    unpublish: (onUnpublished: () => void) =>
      run(
        "unpublish",
        (headers) => post("unpublish", headers),
        () => {
          onUnpublished();
          void refresh("Unpublished");
        },
      ),
    discard: (onDiscarded: () => Promise<void>) =>
      run(
        "discard",
        (headers) => post("discard", headers),
        () =>
          onDiscarded().catch(() => {
            setFailure(
              "The changes were discarded, but the text could not be loaded. Reload the page.",
            );
          }),
      ),
    remove: (onDeleted: () => void) =>
      run(
        "delete",
        (headers) => apiMutation(path, { method: "DELETE", headers }),
        onDeleted,
      ),
  };
}

export type Publication = ReturnType<typeof usePublication<string>>;
