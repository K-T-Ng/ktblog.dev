import { useRef, useState } from "react";

import { refreshPublicContent } from "@/app/admin/actions";
import { apiMutation } from "@/lib/api/mutation";
import type { components } from "@/lib/api/schema";
import { lockHeader, problemCode, type EditLock } from "./use-edit-lock";

export type ContentState = components["schemas"]["ContentStateResponse"];
export type PublicationAction = "publish" | "unpublish" | "discard" | "delete";
export type FieldErrors = Partial<Record<string, string>>;
type Change = "Published" | "Unpublished";

const FAILURES: Record<PublicationAction, string> = {
  publish: "Could not publish. Try again.",
  unpublish: "Could not unpublish. Try again.",
  discard: "Could not discard the changes. Try again.",
  delete: "Could not delete. Try again.",
};
const CONFLICT =
  "The stored copy has changed since this tab loaded it. Copy any text you want to keep, then reload the page.";

/** The field errors a refused publish carries (spec §3.6), if it was one. */
async function refusedFields(
  response: Response,
  code: string | undefined,
): Promise<FieldErrors | null> {
  if (code === "slug_taken") {
    return { slug: "Another post already uses this slug." };
  }
  if (code !== "publish_invalid") return null;
  // The contract does not describe the body of a problem.
  const { errors } = (await response.json()) as {
    errors: { field: string; message: string }[];
  };
  return Object.fromEntries(
    errors.map(({ field, message }) => [field, message]),
  );
}

/**
 * Publishes, unpublishes, discards and deletes the item whose lock is held,
 * and then expires what readers have cached (spec §3.2, §9.5).
 */
export function usePublication({
  itemId,
  kind,
  lock,
  save,
  revision,
  onRefused,
}: {
  itemId: number;
  kind: Parameters<typeof refreshPublicContent>[0];
  lock: EditLock;
  /** Resolves to whether everything on screen is now stored. */
  save: () => Promise<boolean>;
  revision: () => number;
  onRefused: (errors: FieldErrors) => void;
}) {
  const path = `/api/admin/content/${itemId}` as const;
  const [pending, setPending] = useState<PublicationAction | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  // The change readers may not see yet, because the refresh failed.
  const [stale, setStale] = useState<Change | null>(null);
  const busy = useRef(false);

  async function refresh(change: Change) {
    try {
      await refreshPublicContent(kind);
      setStale(null);
    } catch {
      setStale(change);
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
      if (!(await save())) return;
      const token = lock.heldToken();
      if (!token) return;
      const response = await send(lockHeader(token));
      lock.noteSignIn(response);
      const code = await problemCode(response);
      // An item that is already gone was deleted by a request whose answer was lost.
      if (response.ok || (action === "delete" && code === "item_not_found")) {
        await done(response);
      } else if (code === "edit_lock_lost") {
        lock.lose(token);
      } else {
        const refused = await refusedFields(response, code);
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
    clearErrors(fields: string[]) {
      setErrors((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([name]) => !fields.includes(name)),
        ),
      );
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
    unpublish: (onUnpublished: (state: ContentState) => void) =>
      run(
        "unpublish",
        (headers) => post("unpublish", headers),
        async (response) => {
          onUnpublished(await response.json());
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

export type Publication = ReturnType<typeof usePublication>;
