import { X } from "lucide-react";
import { useRef } from "react";
import { flushSync } from "react-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readOnlyStyle } from "@/lib/admin/use-content-editor";
import { cn } from "@/lib/utils";

const MAX_LINKS = 10;
const MAX_LINK_LENGTH = 2_048;

/** One field per link of a project. */
export function LinkFields({
  links,
  readOnly,
  onChange,
}: {
  links: string[];
  readOnly: boolean;
  onChange: (links: string[]) => void;
}) {
  const addButton = useRef<HTMLButtonElement>(null);

  function remove(index: number) {
    // With all links in use, "Add link" takes focus only once one is gone.
    flushSync(() => onChange(links.toSpliced(index, 1)));
    addButton.current?.focus();
  }

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium">Links</legend>
      {links.map((link, index) => (
        <div key={index} className="flex gap-2">
          <Input
            type="url"
            aria-label={`Link ${index + 1}`}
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
      ))}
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
