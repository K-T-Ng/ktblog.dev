import { useCallback, useEffect, useRef, useState } from "react";

import { apiMutation } from "@/lib/api/mutation";
import type { components } from "@/lib/api/schema";

const RENEW_EVERY_MS = 30_000;
// After a reload, the release of the old page can arrive after this request.
const RETRY_HELD_AFTER_MS = 1_000;

export type LockState =
  "acquiring" | "editing" | "held_elsewhere" | "lost" | "failed";

export const lockHeader = (token: string) => ({ "X-Edit-Lock": token });

/** The `code` of an API problem, or undefined for any other response. */
export async function problemCode(response: Response) {
  if (response.ok) return undefined;
  try {
    return ((await response.clone().json()) as { code?: string }).code;
  } catch {
    return undefined;
  }
}

/**
 * Holds the edit lock of a content item while the page is shown (ADR 0011).
 * `loadCopy` runs once the lock is ours and before editing starts, so that the
 * text is the latest saved one. It must drop its answer when `isStale()`, and
 * keep its identity between renders.
 */
export function useEditLock(
  itemId: number,
  loadCopy: (isStale: () => boolean) => Promise<void>,
) {
  const path = `/api/admin/content/${itemId}/lock` as const;
  const [state, setState] = useState<LockState>("acquiring");
  const token = useRef<string | null>(null);
  // Rises each time the page is left, so that late answers are dropped.
  const visit = useRef(0);

  const release = useCallback(
    (held: string) => {
      apiMutation(path, {
        method: "DELETE",
        headers: lockHeader(held),
        keepalive: true,
      }).catch(() => {
        // Nobody is left to tell; the lock lapses on its own.
      });
    },
    [path],
  );

  const drop = useCallback(() => {
    if (token.current) release(token.current);
    token.current = null;
  }, [release]);

  /** Resolves to where that leaves the page, or null when it was left. */
  const acquire = useCallback(
    async (takeOver: boolean): Promise<LockState | null> => {
      const started = visit.current;
      const left = () => visit.current !== started;
      const request = () =>
        apiMutation(path, { method: "POST", body: { takeOver } });
      try {
        let response = await request();
        if ((await problemCode(response)) === "edit_lock_held") {
          await new Promise((done) => setTimeout(done, RETRY_HELD_AFTER_MS));
          if (left()) return null;
          response = await request();
        }
        if ((await problemCode(response)) === "edit_lock_held") {
          return left() ? null : "held_elsewhere";
        }
        if (!response.ok) {
          throw new Error(`POST ${path} answered ${response.status}`);
        }
        const lock: components["schemas"]["EditLockResponse"] =
          await response.json();
        if (left()) {
          release(lock.token);
          return null;
        }
        token.current = lock.token;
        const isStale = () => left() || token.current !== lock.token;
        await loadCopy(isStale);
        return isStale() ? null : "editing";
      } catch {
        if (left()) return null;
        drop();
        return "failed";
      }
    },
    [path, loadCopy, release, drop],
  );

  const enter = useCallback(
    (takeOver: boolean) =>
      void acquire(takeOver).then((next) => {
        if (next) setState(next);
      }),
    [acquire],
  );

  /** The API no longer accepts `held`. */
  const lose = useCallback((held: string) => {
    if (token.current !== held) return;
    token.current = null;
    setState("lost");
  }, []);

  const renew = useCallback(async () => {
    const held = token.current;
    if (!held) return;
    try {
      const response = await apiMutation(path, {
        method: "PUT",
        headers: lockHeader(held),
      });
      const code = await problemCode(response);
      if (code === "edit_lock_lost" || code === "item_not_found") lose(held);
    } catch {
      // Offline or asleep: the next renewal tries again.
    }
  }, [path, lose]);

  useEffect(() => {
    function leave() {
      visit.current += 1;
      drop();
      setState("acquiring");
    }
    // A page restored from the back/forward cache gave its lock up on leaving.
    function comeBack(event: PageTransitionEvent) {
      if (event.persisted) enter(false);
    }

    enter(false);
    const timer = setInterval(renew, RENEW_EVERY_MS);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", comeBack);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", comeBack);
      leave();
    };
  }, [enter, renew, drop]);

  const retry = (takeOver: boolean) => {
    setState("acquiring");
    enter(takeOver);
  };

  return {
    state,
    /** The token to write with, or null when the lock is not ours. */
    heldToken: useCallback(() => token.current, []),
    lose,
    takeOver: () => retry(true),
    tryAgain: () => retry(false),
  };
}
