import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import { useLeaveWarning } from "./use-leave-warning";
import { lockHeader, type EditLock } from "./use-edit-lock";
import { apiMutation } from "@/lib/api/mutation";
import { problemCode } from "@/lib/api/problem";
import type { components } from "@/lib/api/schema";

const SAVE_AFTER_MS = 2_000;
// The last delay repeats.
const RETRY_AFTER_MS = [2_000, 5_000, 10_000, 30_000];

type SavedDraft = components["schemas"]["SavedDraftResponse"];
// "conflict": the stored copy moved on, so no retry can succeed.
type Failure = { kind: "retry" | "conflict"; attempt: number };
/** "resent": an earlier payload got through, so newer text may be waiting. */
type Outcome = "saved" | "resent" | "not_saved";

/**
 * Holds a payload the API may or may not have stored. It is sent again
 * unchanged, which the API accepts if it did store it (ADR 0011).
 */
export function useUnconfirmed<Payload>() {
  const [slot] = useState(() => {
    let held: Payload | null = null;
    return {
      get: () => held,
      set: (payload: Payload | null) => {
        held = payload;
      },
    };
  });
  return slot;
}

/**
 * Saves a working copy shortly after its last change, one request at a time,
 * and tries again until it is stored (spec §3.7).
 */
export function useAutosave<Payload>({
  url,
  lock,
  changes,
  dirty,
  next,
  unconfirmed,
  onSaved,
}: {
  url: `/api/${string}`;
  lock: EditLock;
  /** What is on screen: a new value restarts the wait before saving. */
  changes: unknown;
  dirty: boolean;
  /**
   * The payload that saves what is on screen now, or null when it is saved.
   * Keeps its identity between renders.
   */
  next: () => Payload | null;
  unconfirmed: ReturnType<typeof useUnconfirmed<Payload>>;
  onSaved: (payload: Payload, draft: SavedDraft) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [held, hold] = useState(false);
  const running = useRef<Promise<void> | null>(null);
  const requested = useRef(false);

  const editing = lock.state === "editing";
  // A failure of an earlier turn at editing says nothing about the next one.
  if (!editing && failure) setFailure(null);

  async function saveOnce(token: string): Promise<Outcome> {
    const earlier = unconfirmed.get();
    const payload = earlier ?? next();
    if (!payload) {
      setFailure(null);
      return "not_saved";
    }
    unconfirmed.set(payload);
    setSaving(true);
    const failed = (kind: Failure["kind"]) =>
      setFailure((last) => ({ kind, attempt: last ? last.attempt + 1 : 0 }));
    try {
      const response = await apiMutation(url, {
        method: "PUT",
        headers: lockHeader(token),
        body: payload,
      });
      lock.noteSignIn(response);
      const code = await problemCode(response);
      if (code === "edit_lock_lost") {
        lock.lose(token);
      } else if (!response.ok) {
        // Refused for what it holds, so it was not stored and never will be.
        if (response.status === 400 || code === "action_not_allowed") {
          unconfirmed.set(null);
        }
        failed(code === "revision_conflict" ? "conflict" : "retry");
      } else {
        const draft: SavedDraft = await response.json();
        unconfirmed.set(null);
        onSaved(payload, draft);
        setFailure(null);
        setSavedAt(
          new Date().toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
        return earlier ? "resent" : "saved";
      }
    } catch {
      failed("retry");
    } finally {
      setSaving(false);
    }
    return "not_saved";
  }

  async function saveAll() {
    let again;
    do {
      requested.current = false;
      const token = lock.heldToken();
      const outcome = token ? await saveOnce(token) : "not_saved";
      again =
        outcome === "resent" || (outcome === "saved" && requested.current);
    } while (again);
  }

  /** Saves now; what is asked for while a save runs goes into the next one. */
  function flush() {
    if (running.current) {
      requested.current = true;
    } else {
      running.current = saveAll().finally(() => {
        running.current = null;
      });
    }
    return running.current;
  }

  // The last save of a page being closed, with the token it is about to give up.
  async function saveBeforeRelease(token: string) {
    await running.current;
    if ((await saveOnce(token)) === "resent") await saveOnce(token);
  }

  const onLeave = useEffectEvent(() => lock.beforeRelease(saveBeforeRelease));
  useEffect(() => onLeave());

  const flushNow = useEffectEvent(() => void flush());
  const active = editing && !lock.signedOut && !held;

  useEffect(() => {
    if (!active || failure || !dirty) return;
    const timer = setTimeout(flushNow, SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [changes, active, failure, dirty]);

  useEffect(() => {
    if (!active || failure?.kind !== "retry") return;
    const delay = RETRY_AFTER_MS[failure.attempt] ?? RETRY_AFTER_MS.at(-1);
    const timer = setTimeout(flushNow, delay);
    return () => clearTimeout(timer);
  }, [active, failure]);

  /** For a sign-in that had expired: opens or saves if it is back. */
  async function resume() {
    if (lock.state === "failed") lock.tryAgain();
    else if (await lock.renew()) await flush();
  }

  const onReturn = useEffectEvent(() => {
    if (document.visibilityState === "visible") void resume();
  });

  useEffect(() => {
    if (!lock.signedOut) return;
    const listener = () => onReturn();
    window.addEventListener("focus", listener);
    document.addEventListener("visibilitychange", listener);
    return () => {
      window.removeEventListener("focus", listener);
      document.removeEventListener("visibilitychange", listener);
    };
  }, [lock.signedOut]);

  const hasUnsaved = useCallback(
    () => unconfirmed.get() !== null || next() !== null,
    [unconfirmed, next],
  );
  useLeaveWarning(dirty || saving || failure !== null, hasUnsaved);

  return {
    saving,
    savedAt,
    failure: failure?.kind ?? null,
    flush,
    resume,
    /** Stops saving by itself while held; `flush` still saves. */
    hold,
  };
}
