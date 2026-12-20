import { cn } from "@/lib/utils";

export function WindowFrame({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "border-border bg-card overflow-hidden rounded-[var(--radius)] border",
        className,
      )}
    >
      <div className="window-bar">
        <span className="window-dots" aria-hidden="true">
          <span className="window-dot" />
          <span className="window-dot" />
          <span className="window-dot window-dot-active" />
        </span>
        <span className="window-label">{title}</span>
      </div>
      {children}
    </div>
  );
}
