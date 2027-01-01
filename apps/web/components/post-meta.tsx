import { DateLabel } from "@/components/date-label";

export function PostMeta({
  publishedAt,
  updatedAt,
  readingMinutes,
  children,
}: {
  publishedAt: string;
  updatedAt?: string | null;
  readingMinutes: number;
  children?: React.ReactNode;
}) {
  return (
    <p className="text-muted-foreground font-mono text-sm">
      <DateLabel isoDate={publishedAt} />
      {updatedAt ? (
        <>
          {" "}
          · updated <DateLabel isoDate={updatedAt} />
        </>
      ) : null}{" "}
      · {readingMinutes} min read
      {children}
    </p>
  );
}
