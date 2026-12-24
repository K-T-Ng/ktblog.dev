import { DateLabel } from "@/components/date-label";

export function PostMeta({
  publishedAt,
  updatedAt,
  readingMinutes,
}: {
  publishedAt: string;
  updatedAt?: string | null;
  readingMinutes: number;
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
    </p>
  );
}
