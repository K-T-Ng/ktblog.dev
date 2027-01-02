import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import { requestTimeout } from "@/lib/api/request-timeout";
import type { components } from "@/lib/api/schema";
import type { PublicContentKind } from "./refresh-public-content";
import { useAutosave, useUnconfirmed } from "./use-autosave";
import { useEditLock } from "./use-edit-lock";
import { usePublication } from "./use-publication";

/** What the API stores of any working copy, besides its fields. */
type Stored = Pick<
  components["schemas"]["AdminPostResponse"],
  "id" | "revision" | "status"
>;
export type Confirmed = "discard" | "unpublish" | "delete";

/** A field, or a place in a list field, as a publish error names it. */
type ErrorField<Name extends PropertyKey> =
  Name | `${Name & string}[${number}]${string}`;

/** The text on screen, and what a kind keeps track of beside it. */
type Draft<Fields, Extra> = { fields: Fields; extra: Extra };

/** What sets one kind of content apart from another in its editor. */
export type ContentType<
  Item extends Stored & Fields,
  Fields extends Record<string, unknown>,
  Extra,
> = {
  /** For element ids and messages, such as "post". */
  noun: string;
  /** What messages call the item, where the noun does not read well. */
  name?: string;
  /** The admin list the editor belongs to; About, a single page, has none. */
  list?: { href: "/admin/posts" | "/admin/projects"; label: string };
  refreshes: PublicContentKind;
  /**
   * What the confirmation says that unpublishing does to readers. Left out for
   * an item that is always public: it cannot be unpublished or deleted.
   */
  unpublishWarning?: string;
  /** What the confirmation says that deleting does, if not only the usual. */
  deleteWarning?: string;
  /** Where the working copy is read; it is saved to `/draft` below it. */
  url: (id: number) => `/api/${string}`;
  /**
   * Only the fields, in the order they appear on screen: a refused publish
   * focuses the first refused one in that order.
   */
  fieldsOf: (source: Fields) => Fields;
  extraOf: (item: Item) => Extra;
  /**
   * `changed` names the fields and list entries that are no longer what a
   * publish refused.
   */
  change: <Name extends keyof Fields>(
    draft: Draft<Fields, Extra>,
    name: Name,
    value: Fields[Name],
  ) => Draft<Fields, Extra> & { changed: ErrorField<keyof Fields>[] };
  /** Takes over what the API may have changed without raising the revision. */
  merge: (draft: Draft<Fields, Extra>, stored: Item) => Draft<Fields, Extra>;
  /** What a publish from this editor changes besides the status. */
  published: (extra: Extra) => Extra;
};

/** How a text field looks while it cannot be changed. */
export const readOnlyStyle =
  "read-only:bg-muted read-only:text-muted-foreground";

/** Whether two JSON values hold the same, however deeply. */
function sameValue(one: unknown, other: unknown): boolean {
  if (one === other) return true;
  if (typeof one !== "object" || typeof other !== "object") return false;
  if (one === null || other === null) return false;
  const names = Object.keys(one);
  return (
    names.length === Object.keys(other).length &&
    names.every((name) =>
      sameValue(
        (one as Record<string, unknown>)[name],
        (other as Record<string, unknown>)[name],
      ),
    )
  );
}

const isDirty = ({ fields, saved }: { fields: unknown; saved: unknown }) =>
  !sameValue(fields, saved);

/** Text of one field that was on screen, unsaved, when another replaced it. */
export type ReplacedText = { field: string; text: string };

const asText = (value: unknown): string =>
  Array.isArray(value)
    ? value
        .map((entry) =>
          typeof entry === "string" ? entry : Object.values(entry).join(": "),
        )
        .join("\n")
    : String(value);

/** The unsaved fields of `before` that `after` no longer holds. */
function replacedText<Fields extends Record<string, unknown>>(
  before: { fields: Fields; saved: Fields },
  after: Fields,
): ReplacedText[] {
  return Object.entries(before.fields)
    .filter(
      ([name, value]) =>
        !sameValue(value, before.saved[name]) && !sameValue(value, after[name]),
    )
    .map(([field, value]) => ({ field, text: asText(value) }));
}

function copyOf<
  Item extends Stored & Fields,
  Fields extends Record<string, unknown>,
  Extra,
>(type: ContentType<Item, Fields, Extra>, item: Item) {
  const fields = type.fieldsOf(item);
  return {
    fields,
    saved: fields,
    revision: item.revision,
    status: item.status,
    extra: type.extraOf(item),
  };
}

/**
 * The editing flow of a content item: it holds the lock, saves the working copy
 * by itself and runs the publishing actions (spec §3.2, §3.7).
 * `type` keeps its identity between renders.
 */
export function useContentEditor<
  Item extends Stored & Fields,
  Fields extends Record<string, unknown>,
  Extra,
>(type: ContentType<Item, Fields, Extra>, item: Item) {
  type Name = keyof Fields & string;
  type TextName = {
    [Key in Name]: Fields[Key] extends string ? Key : never;
  }[Name];
  type Refusable = ErrorField<Name>;
  type Payload = Fields & { revision: number };

  type Copy = ReturnType<typeof copyOf<Item, Fields, Extra>>;

  const [copy, setCopy] = useState(() => copyOf(type, item));
  // What a save reads: it goes on after the render that started it.
  const latest = useRef(copy);
  const unconfirmed = useUnconfirmed<Payload>();
  const router = useRouter();
  const [replaced, setReplaced] = useState<ReplacedText[]>([]);
  // The field to focus; a new object for each refused publish.
  const [refused, setRefused] = useState<{ field: Refusable } | null>(null);
  const url = type.url(item.id);

  const update = useCallback((change: (current: Copy) => Copy) => {
    latest.current = change(latest.current);
    setCopy(latest.current);
  }, []);

  const fetchStored = useCallback(
    async (noteAnswer?: (answer: Response) => void): Promise<Item> => {
      const response = await fetch(url, {
        cache: "no-store",
        signal: requestTimeout(),
      });
      noteAnswer?.(response);
      if (!response.ok) {
        throw new Error(`GET ${url} answered ${response.status}`);
      }
      return response.json();
    },
    [url],
  );

  const loadCopy = useCallback(
    async (isStale: () => boolean, noteSignIn: (answer: Response) => void) => {
      const stored = await fetchStored(noteSignIn);
      if (isStale()) return;
      const sent = unconfirmed.get();
      unconfirmed.set(null);
      // At the same revision, unsaved text of this tab mostly still applies.
      update((before) => {
        // A save whose answer was lost is this tab's own change, not another's.
        const wasStored =
          sent !== null &&
          stored.revision === sent.revision + 1 &&
          sameValue(type.fieldsOf(sent), type.fieldsOf(stored));
        const current = wasStored
          ? {
              ...before,
              revision: stored.revision,
              saved: type.fieldsOf(sent),
            }
          : before;
        const next =
          stored.revision !== current.revision
            ? copyOf(type, stored)
            : {
                ...current,
                ...type.merge(current, stored),
                status: stored.status,
              };
        // Even a merge at the same revision can replace a field.
        const lost = replacedText(current, next.fields);
        // Added to what an earlier load replaced and is still to be copied.
        if (lost.length) setReplaced((earlier) => [...earlier, ...lost]);
        return next;
      });
    },
    [fetchStored, update, unconfirmed, type],
  );

  const nextPayload = useCallback((): Payload | null => {
    const { fields, revision } = latest.current;
    return isDirty(latest.current) ? { revision, ...fields } : null;
  }, []);

  const lock = useEditLock(item.id, loadCopy);
  const editing = lock.state === "editing";
  const dirty = isDirty(copy);

  const autosave = useAutosave({
    url: `${url}/draft`,
    lock,
    changes: copy.fields,
    dirty,
    next: nextPayload,
    unconfirmed,
    onSaved: (payload, draft) =>
      update((current) => ({
        ...current,
        ...draft,
        saved: type.fieldsOf(payload),
      })),
  });

  const publication = usePublication<Refusable>({
    itemId: item.id,
    kind: type.refreshes,
    lock,
    save: async () => {
      autosave.hold(true);
      await autosave.flush();
      return unconfirmed.get() === null && nextPayload() === null;
    },
    settle: () => autosave.hold(false),
    revision: () => latest.current.revision,
    onRefused: (errors) => {
      const order = Object.keys(type.fieldsOf(latest.current.fields)) as Name[];
      // The entries of a list come from the API in their order.
      const [field] = order.flatMap((name) =>
        (Object.keys(errors) as Refusable[]).filter(
          (key) => key === name || key.startsWith(`${name}[`),
        ),
      );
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
    document.getElementById(`${type.noun}-${refused.field}`)?.focus();
  }, [refused, type]);

  // Unsaved text of a discarded or deleted copy must never be sent.
  async function reloadDiscarded() {
    unconfirmed.set(null);
    const stored = await fetchStored();
    update(() => copyOf(type, stored));
    // With nothing left to send, this also forgets a failed save.
    await autosave.flush();
  }

  async function leaveDeleted() {
    unconfirmed.set(null);
    update((current) => ({
      ...current,
      saved: type.fieldsOf(current.fields),
    }));
    await autosave.flush();
    if (type.list) router.replace(type.list.href);
  }

  function publish() {
    void publication.publish(({ status }) =>
      update((current) => ({
        ...current,
        status,
        extra: type.published(current.extra),
      })),
    );
  }

  function runConfirmed(action: Confirmed) {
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

  function change<Changed extends Name>(name: Changed, value: Fields[Changed]) {
    const { changed, fields, extra } = type.change(latest.current, name, value);
    update((current) => ({ ...current, fields, extra }));
    publication.clearErrors(changed as Refusable[]);
  }

  /** The id of the element that shows a field's publish error. */
  const errorId = (name: Refusable) => `${type.noun}-${name}-error`;

  /** What a text input of one field needs. */
  const fieldProps = (name: TextName) => ({
    id: `${type.noun}-${name}`,
    value: copy.fields[name] as string,
    readOnly: !writable,
    "aria-invalid": publication.errors[name] ? true : undefined,
    "aria-describedby": publication.errors[name] ? errorId(name) : undefined,
    className: readOnlyStyle,
    onChange: (event: { target: { value: string } }) =>
      change(name, event.target.value as Fields[TextName]),
  });

  return {
    noun: type.noun,
    name: type.name ?? type.noun,
    list: type.list,
    unpublishWarning: type.unpublishWarning,
    deleteWarning: type.deleteWarning,
    fields: copy.fields,
    extra: copy.extra,
    status: copy.status,
    dirty,
    lock,
    editing,
    writable,
    autosave,
    publication,
    publish,
    runConfirmed,
    change,
    errorId,
    fieldProps,
    replaced,
    dismissReplaced: () => setReplaced([]),
  };
}
