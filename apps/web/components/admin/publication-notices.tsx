import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { Publication } from "@/lib/admin/use-publication";

/** What the last publish, removal or move left to tell. */
export function PublicationNotices({
  publication: { failure, errors, stale, refreshing, retryRefresh },
}: {
  publication: Pick<
    Publication,
    "failure" | "errors" | "refreshing" | "retryRefresh"
  > & {
    /** The change readers may not see yet, if the refresh failed. */
    stale: string | null;
  };
}) {
  const refused = Object.keys(errors).length;
  return (
    <>
      {refused ? (
        <Alert variant="destructive" className="mb-4">
          <AlertTitle>This cannot be published yet.</AlertTitle>
          <AlertDescription>
            Fix the{" "}
            {refused === 1 ? "marked field" : `${refused} marked fields`}, then
            publish again.
          </AlertDescription>
        </Alert>
      ) : null}
      {failure ? (
        <p role="alert" className="text-destructive mb-4 text-sm">
          {failure}
        </p>
      ) : null}
      {stale ? (
        <Alert className="mb-4">
          <AlertTitle>
            {stale}, but readers may see the old version for up to 5 minutes.
          </AlertTitle>
          <AlertDescription>
            <p>The public pages could not be refreshed.</p>
            <Button
              size="sm"
              className="mt-2"
              disabled={refreshing}
              onClick={retryRefresh}
            >
              {refreshing ? "Retrying…" : "Retry"}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
    </>
  );
}
