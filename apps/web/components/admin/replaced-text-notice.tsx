import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ReplacedText } from "@/lib/admin/use-content-editor";
import { CopyButton } from "./copy-button";

/** "techTags" as "tech tags". */
const inWords = (field: string) =>
  field.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);

/** The unsaved text a newer stored copy replaced, kept until dismissed. */
export function ReplacedTextNotice({
  replaced,
  onDismiss,
}: {
  replaced: ReplacedText[];
  onDismiss: () => void;
}) {
  if (replaced.length === 0) return null;
  return (
    <Alert className="mb-4">
      <AlertTitle>Unsaved text was replaced.</AlertTitle>
      <AlertDescription>
        <p>
          A newer saved copy was loaded. Copy what you want to keep from this
          tab before you leave the page.
        </p>
        <ul className="my-2 space-y-2">
          {replaced.map(({ field, text }, index) => (
            <li key={index}>
              <div className="flex items-center gap-2 font-mono text-xs">
                {inWords(field)}
                <CopyButton text={text} label={`Copy ${inWords(field)}`} />
              </div>
              <pre className="bg-muted max-h-32 overflow-auto rounded-md p-2 text-xs whitespace-pre-wrap">
                {text}
              </pre>
            </li>
          ))}
        </ul>
        <Button size="sm" variant="outline" onClick={onDismiss}>
          Dismiss
        </Button>
      </AlertDescription>
    </Alert>
  );
}
