import { X } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readOnlyStyle } from "@/lib/admin/use-content-editor";
import { useLeaveWarning } from "@/lib/admin/use-leave-warning";
import { FieldError } from "./content-editor-frame";

const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 50;

/**
 * A short list of words, such as the tech tags of a project: added with Enter,
 * or on leaving the field.
 */
export function TagInput({
  id,
  label,
  listLabel,
  noun,
  error,
  tags,
  readOnly,
  onChange,
}: {
  id: string;
  label: string;
  listLabel: string;
  /** What the hint calls the entries, such as "tags". */
  noun: string;
  /** Why publishing was refused for the list. */
  error?: string;
  tags: string[];
  readOnly: boolean;
  onChange: (tags: string[]) => void;
}) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const full = tags.length >= MAX_TAGS;

  // Text that is not a tag yet is not saved, so closing the page would lose it.
  const pending = useRef("");
  const hasPending = useCallback(() => pending.current.trim() !== "", []);
  useLeaveWarning(text.trim() !== "", hasPending);

  function type(next: string) {
    pending.current = next;
    setText(next);
  }

  function add() {
    if (readOnly) return;
    const tag = text.trim();
    type("");
    if (tag && !full && !tags.includes(tag)) onChange([...tags, tag]);
  }

  function remove(index: number) {
    onChange(tags.toSpliced(index, 1));
    // The button that had the focus is gone.
    input.current?.focus();
  }

  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      {/* Keeps its height, so that the first entry does not move what follows. */}
      <div className="min-h-6">
        {tags.length > 0 ? (
          <ul aria-label={listLabel} className="flex flex-wrap gap-2">
            {tags.map((tag, index) => (
              <li key={`${index}-${tag}`}>
                <Badge variant="secondary" className="h-6 font-mono">
                  {tag}
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="-mr-1.5 size-4"
                    aria-label={`Remove ${tag}`}
                    disabled={readOnly}
                    onClick={() => remove(index)}
                  >
                    <X />
                  </Button>
                </Badge>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <Input
        ref={input}
        id={id}
        value={text}
        maxLength={MAX_TAG_LENGTH}
        readOnly={readOnly || full}
        className={readOnlyStyle}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error ${id}-hint` : `${id}-hint`}
        onChange={(event) => type(event.target.value)}
        onKeyDown={(event) => {
          // The editor's save shortcut runs after this, and saves the tag too.
          const saving = event.ctrlKey || event.metaKey;
          if (saving && event.key.toLowerCase() === "s") add();
          // Enter also ends the composition of an input method.
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          add();
        }}
        onBlur={add}
      />
      <FieldError id={`${id}-error`} message={error} />
      <p id={`${id}-hint`} className="text-muted-foreground text-xs">
        Press Enter to add. Up to {MAX_TAGS} {noun}.
      </p>
    </div>
  );
}
