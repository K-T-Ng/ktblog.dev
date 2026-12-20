export function DateLabel({ isoDate }: { isoDate: string }) {
  const label = new Date(isoDate).toISOString().slice(0, 10);
  return (
    <time
      dateTime={isoDate}
      className="text-muted-foreground font-mono text-sm"
    >
      {label}
    </time>
  );
}
