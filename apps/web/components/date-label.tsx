export function DateLabel({ isoDate }: { isoDate: string }) {
  const label = new Date(isoDate).toLocaleDateString("en-US", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  return (
    <time dateTime={isoDate} className="text-muted-foreground text-sm">
      {label}
    </time>
  );
}
