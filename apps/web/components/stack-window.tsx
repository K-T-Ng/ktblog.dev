import { Badge } from "@/components/ui/badge";
import { WindowFrame } from "@/components/window-frame";
import type { components } from "@/lib/api/schema";

/** The `stack.txt` window of the About page. */
export function StackWindow({
  stack,
}: {
  stack: components["schemas"]["AboutStackGroup"][];
}) {
  if (stack.length === 0) return null;
  return (
    <WindowFrame title="stack.txt" className="mt-8">
      <dl className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-[auto_1fr]">
        {stack.map(({ name, items }, group) => (
          <div key={group} className="contents">
            <dt className="text-muted-foreground font-mono text-sm">{name}</dt>
            <dd className="flex flex-wrap gap-2">
              {items.map((item, index) => (
                <Badge key={index} variant="secondary">
                  {item}
                </Badge>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </WindowFrame>
  );
}
