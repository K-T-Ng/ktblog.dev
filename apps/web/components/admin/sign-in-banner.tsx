import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";

export function SignInBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert className="mb-4">
      <AlertTitle>Sign-in expired.</AlertTitle>
      <AlertDescription>
        <p>
          Your text is still here. Sign in again, then come back to this tab.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {/* A new tab, so that this one keeps the text. */}
          <a
            href="/login?next=%2Fadmin"
            target="_blank"
            rel="noopener"
            className={buttonVariants({ size: "sm" })}
          >
            Sign in (new tab)
          </a>
          <Button size="sm" variant="outline" onClick={onRetry}>
            Retry
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}
