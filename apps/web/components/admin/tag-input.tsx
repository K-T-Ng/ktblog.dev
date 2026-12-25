import { X } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 50;

/** The tech tags of a project: added with Enter, or on leaving the field. */
export function TagInput({
  tags,
  readOnly,
  onChange,
}: {
  tags: string[];
  readOnly: boolean;
  onChange: (tags: string[]) => void;
}) {
  const [text, setText] = useState("");
  const full = tags.length >= MAX_TAGS;

  function add() {
    if (readOnly) return;
    const tag = text.trim();
    setText("");
    if (tag && !full && !tags.includes(tag)) onChange([...tags, tag]);
  }

  return (
    <div className="space-y-1">
      <Label htmlFor="project-tag">Add tech tag</Label>
      {tags.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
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
                  onClick={() => onChange(tags.toSpliced(index, 1))}
                >
                  <X />
                </Button>
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
      <Input
        id="project-tag"
        value={text}
        maxLength={MAX_TAG_LENGTH}
        readOnly={readOnly || full}
        className="read-only:bg-muted"
        aria-describedby="project-tag-hint"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // Enter also ends the composition of an input method.
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          add();
        }}
        onBlur={add}
      />
      <p id="project-tag-hint" className="text-muted-foreground text-xs">
        Press Enter to add. Up to {MAX_TAGS} tags.
      </p>
    </div>
  );
}
