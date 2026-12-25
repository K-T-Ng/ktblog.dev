import { useRef } from "react";
import { flushSync } from "react-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readOnlyStyle } from "@/lib/admin/use-content-editor";
import type { components } from "@/lib/api/schema";
import { cn } from "@/lib/utils";
import { FieldError } from "./content-editor-frame";
import { TagInput } from "./tag-input";

const MAX_GROUPS = 10;
const MAX_NAME_LENGTH = 50;

type Group = components["schemas"]["AboutStackGroup"];

/** The groups of the Stack, each with a name and its items. */
export function StackFields({
  stack,
  readOnly,
  errors,
  onChange,
}: {
  stack: Group[];
  readOnly: boolean;
  /** Publish errors, by the place of a field. */
  errors: Partial<Record<`stack[${number}]${string}`, string>>;
  onChange: (stack: Group[]) => void;
}) {
  const addButton = useRef<HTMLButtonElement>(null);

  function remove(index: number) {
    // With all groups in use, "Add group" takes focus only once one is gone.
    flushSync(() => onChange(stack.toSpliced(index, 1)));
    addButton.current?.focus();
  }

  // The new name takes the focus. An item still being typed is added on that
  // blur, when the click is over, and to the stack that has the new group.
  function add() {
    flushSync(() => onChange([...stack, { name: "", items: [] }]));
    document.getElementById(`about-stack[${stack.length}].name`)?.focus();
  }

  return (
    <fieldset className="mt-6 space-y-3">
      <legend className="mb-2 text-sm font-medium">Stack</legend>
      {stack.map((group, index) => {
        const id = `about-stack[${index}]`;
        const nameError = errors[`stack[${index}].name`];
        const number = index + 1;
        return (
          <div key={index} className="bg-card space-y-3 rounded-lg border p-3">
            <div className="space-y-1">
              <Label htmlFor={`${id}.name`}>Name of group {number}</Label>
              <div className="flex gap-2">
                <Input
                  id={`${id}.name`}
                  value={group.name}
                  maxLength={MAX_NAME_LENGTH}
                  readOnly={readOnly}
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? `${id}.name-error` : undefined}
                  className={cn(readOnlyStyle, "font-mono")}
                  onChange={(event) =>
                    onChange(
                      stack.with(index, { ...group, name: event.target.value }),
                    )
                  }
                />
                <Button
                  variant="ghost"
                  aria-label={`Remove group ${number}`}
                  disabled={readOnly}
                  onClick={() => remove(index)}
                >
                  Remove
                </Button>
              </div>
              <FieldError id={`${id}.name-error`} message={nameError} />
            </div>
            <TagInput
              id={`${id}.items`}
              label={`Add item to group ${number}`}
              listLabel={`Items of group ${number}`}
              noun="items"
              error={errors[`stack[${index}].items`]}
              tags={group.items}
              readOnly={readOnly}
              onChange={(items) =>
                onChange(stack.with(index, { ...group, items }))
              }
            />
          </div>
        );
      })}
      <Button
        ref={addButton}
        variant="outline"
        size="sm"
        disabled={readOnly || stack.length >= MAX_GROUPS}
        // A blur now would add the typed item and move this button away.
        onMouseDown={(event) => event.preventDefault()}
        onClick={add}
      >
        Add group
      </Button>
    </fieldset>
  );
}
