import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
            className="read-only:bg-muted read-only:text-muted-foreground font-mono"
            onChange={(event) =>
              onChange(links.with(index, event.target.value))
            }
          />
          <Button
            variant="outline"
            size="icon"
            aria-label={`Remove link ${index + 1}`}
            disabled={readOnly}
            onClick={() => onChange(links.toSpliced(index, 1))}
          >
            <X />
          </Button>
        </div>
      ))}
      <Button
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
