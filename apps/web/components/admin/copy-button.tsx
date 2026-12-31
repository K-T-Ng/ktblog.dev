import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  COPY_FAILED_LABEL,
  copyLabel,
  type CopyResult,
  createCopier,
} from "@/lib/copy-feedback";

export function CopyButton({
  text,
  label,
}: {
  text: string;
  /** The button's accessible name, where "copy" does not say enough. */
  label?: string;
}) {
  const [result, setResult] = useState<CopyResult>(null);
  const [copier] = useState(() => createCopier(setResult));

  useEffect(() => copier.cancel, [copier]);

  return (
    <span className="ml-auto flex items-center gap-2">
      {result === "failed" ? (
        <span role="alert" className="text-destructive">
          {COPY_FAILED_LABEL}
        </span>
      ) : null}
      <Button
        variant="ghost"
        size="xs"
        aria-label={label}
        onClick={() => copier.copy(text)}
      >
        {copyLabel(result)}
      </Button>
    </span>
  );
}
