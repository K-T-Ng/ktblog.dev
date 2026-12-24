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
  loadCopy: (
    isStale: () => boolean,
    noteSignIn: (response: Response) => void,
  ) => Promise<void>,
) {
  const path = `/api/admin/content/${itemId}/lock` as const;
  const [state, setState] = useState<LockState>("acquiring");
  const [signedOut, setSignedOut] = useState(false);
  const token = useRef<string | null>(null);
  const lastSave = useRef<((token: string) => Promise<void>) | null>(null);
  // Rises each time the page is left, so that late answers are dropped.
  const visit = useRef(0);
  // The visit whose request for the lock is under way, if any.
  const asking = useRef<number | null>(null);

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

  /** Gives the lock up once the last save, which needs it, is done. */
  const saveAndDrop = useCallback(() => {
    const held = token.current;
    token.current = null;
    if (!held) return;
    void Promise.resolve(lastSave.current?.(held)).finally(() => release(held));
  }, [release]);

  /** Learns from an answer of the API whether the sign-in still holds. */
  const noteSignIn = useCallback((response: Response) => {
    // A server error may come from before the sign-in was looked at.
    if (response.status < 500) setSignedOut(response.status === 401);
  }, []);

  /** Resolves to where that leaves the page, or null when it was left. */
  const acquire = useCallback(
    async (takeOver: boolean): Promise<LockState | null> => {
      const started = visit.current;
      const left = () => visit.current !== started;
      const request = async () => {
        const response = await apiMutation(path, {
          method: "POST",
          body: { takeOver },
        });
        noteSignIn(response);
        return response;
      };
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
        await loadCopy(isStale, noteSignIn);
        return isStale() ? null : "editing";
      } catch {
        if (left()) return null;
        drop();
        return "failed";
      }
    },
    [path, loadCopy, release, drop, noteSignIn],
  );

  const enter = useCallback(
    (takeOver: boolean) => {
      asking.current = visit.current;
      void acquire(takeOver).then((next) => {
        if (!next) return;
        asking.current = null;
        setState(next);
      });
    },
    [acquire],
  );

  /** The API no longer accepts `held`. */
  const lose = useCallback((held: string) => {
    if (token.current !== held) return;
    token.current = null;
    // Its request was answered, even if the copy is still loading.
    asking.current = null;
    setState("lost");
  }, []);

  /** Resolves to whether the API renewed the lock. */
  const renew = useCallback(async () => {
    const held = token.current;
    if (!held) return false;
    try {
      const response = await apiMutation(path, {
        method: "PUT",
        headers: lockHeader(held),
      });
      noteSignIn(response);
      const code = await problemCode(response);
      if (code === "edit_lock_lost" || code === "item_not_found") lose(held);
      return response.ok;
    } catch {
      // Offline or asleep: the next renewal tries again.
      return false;
    }
  }, [path, noteSignIn, lose]);

  useEffect(() => {
    // A closing page cannot wait for a save: the browser warns instead.
    function leave(giveUp: () => void = drop) {
      visit.current += 1;
      giveUp();
      setState("acquiring");
    }
    // A page restored from the back/forward cache gave its lock up on leaving.
    function comeBack(event: PageTransitionEvent) {
      if (event.persisted) enter(false);
    }

    enter(false);
    const timer = setInterval(renew, RENEW_EVERY_MS);
    const onPageHide = () => leave();
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", comeBack);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", comeBack);
      leave(saveAndDrop);
    };
  }, [enter, renew, drop, saveAndDrop]);

  const retry = (takeOver: boolean) => {
    // A second request would find the lock held by this very tab.
    if (asking.current === visit.current) return;
    setState("acquiring");
    enter(takeOver);
  };

  return {
    state,
    /** The token to write with, or null when the lock is not ours. */
    heldToken: useCallback(() => token.current, []),
    lose,
    renew,
    signedOut,
    noteSignIn,
    /** `save` gets one last turn when the page is closed within the app. */
    beforeRelease: useCallback((save: (token: string) => Promise<void>) => {
      lastSave.current = save;
    }, []),
    takeOver: () => retry(true),
    tryAgain: () => retry(false),
  };
}

export type EditLock = ReturnType<typeof useEditLock>;
