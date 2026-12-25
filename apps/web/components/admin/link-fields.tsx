import { X } from "lucide-react";
import { useRef } from "react";
import { flushSync } from "react-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readOnlyStyle } from "@/lib/admin/use-content-editor";
import { cn } from "@/lib/utils";
import { FieldError } from "./content-editor-frame";

const MAX_LINKS = 10;
const MAX_LINK_LENGTH = 2_048;

/** Empty fields are on screen only. */
export const isStored = (link: string) => link.trim() !== "";

/** One field per link of a project. */
export function LinkFields({
  links,
  readOnly,
  errors,
  onChange,
}: {
  links: string[];
  readOnly: boolean;
  /** Publish errors, by the place of a link among the stored ones. */
  errors: Partial<Record<`links[${number}]`, string>>;
  onChange: (links: string[]) => void;
}) {
  const addButton = useRef<HTMLButtonElement>(null);

  function remove(index: number) {
    // With all links in use, "Add link" takes focus only once one is gone.
    flushSync(() => onChange(links.toSpliced(index, 1)));
    addButton.current?.focus();
  }

  let stored = 0;
  const fields = links.map((link) => {
    const name = isStored(link) ? (`links[${stored++}]` as const) : null;
    return { link, name, error: name ? errors[name] : undefined };
  });

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium">Links</legend>
      {fields.map(({ link, name, error }, index) => {
        const id = name ? `project-${name}` : undefined;
        return (
          <div key={index} className="space-y-1">
            <div className="flex gap-2">
              <Input
                id={id}
                type="url"
                aria-label={`Link ${index + 1}`}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                value={link}
                maxLength={MAX_LINK_LENGTH}
                readOnly={readOnly}
                className={cn(readOnlyStyle, "font-mono")}
                onChange={(event) =>
                  onChange(links.with(index, event.target.value))
                }
              />
              <Button
                variant="outline"
                size="icon"
                aria-label={`Remove link ${index + 1}`}
                disabled={readOnly}
                onClick={() => remove(index)}
              >
                <X />
              </Button>
            </div>
            <FieldError id={`${id}-error`} message={error} />
          </div>
        );
      })}
      <Button
        ref={addButton}
        variant="outline"
        size="sm"
        disabled={readOnly || links.length >= MAX_LINKS}
        onClick={() => onChange([...links, ""])}
      >
        Add link
      </Button>
    </fieldset>
  );
}
