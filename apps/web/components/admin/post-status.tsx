import { Badge } from "@/components/ui/badge";
import type { AdminPostSummary } from "@/lib/api/admin";

export function PostStatus({ status }: { status: AdminPostSummary["status"] }) {
  if (status === "draft") return <Badge variant="outline">Draft</Badge>;
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      <Badge>Published</Badge>
      {status === "published_with_changes" ? (
        <Badge variant="secondary">Unpublished changes</Badge>
      ) : null}
    </span>
  );
}
