import { Moon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
      <Moon className="text-primary size-6" aria-hidden="true" />
      <p className="text-muted-foreground font-mono text-sm">{children}</p>
    </div>
  );
}
