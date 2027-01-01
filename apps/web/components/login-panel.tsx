import { ArrowRight, CircleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { safeReturnPath } from "@/lib/return-path";
import { GithubIcon, GoogleIcon } from "./brand-icons";

const PROVIDERS = [
  {
    id: "github",
    name: "GitHub",
    scopes: "read:user · name, avatar",
    icon: <GithubIcon />,
  },
  {
    id: "google",
    name: "Google",
    scopes: "openid profile · name, avatar",
    icon: <GoogleIcon />,
  },
] satisfies { id: string; name: string; scopes: string; icon: ReactNode }[];

function errorMessage(error: string): string {
  return error === "cancelled"
    ? "Sign-in was cancelled."
    : "Sign-in failed. Please try again.";
}

export function LoginPanel({
  next,
  error,
}: {
  next?: string | null;
  error?: string | null;
}) {
  const returnPath = encodeURIComponent(safeReturnPath(next));

  return (
    <section className="mx-auto max-w-md">
      <p className="text-muted-foreground font-mono text-sm">~/login</p>
      <h1 className="font-heading text-4xl font-extrabold tracking-tight sm:text-5xl">
        Sign in
      </h1>
      <p className="text-muted-foreground mt-4">
        Pick where you already have an account. You&apos;ll come right back to
        where you were.
      </p>
      {error ? (
        <Alert className="mt-6">
          <CircleAlert aria-hidden="true" />
          <AlertDescription>{errorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}
      <ul className="divide-border border-border mt-8 divide-y border-y">
        {PROVIDERS.map(({ id, name, scopes, icon }) => (
          <li key={id}>
            <a
              href={`/api/auth/login/${id}?next=${returnPath}`}
              aria-label={`Continue with ${name}`}
              className="group hover:text-primary focus-visible:text-primary focus-visible:outline-ring flex items-center gap-4 py-4 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <span className="bg-card group-hover:border-primary group-focus-visible:border-primary flex size-10 shrink-0 items-center justify-center rounded-lg border [&_svg]:size-5">
                {icon}
              </span>
              <span className="flex flex-1 flex-col">
                <span className="font-heading text-lg font-bold">{name}</span>
                <span className="text-muted-foreground font-mono text-xs">
                  {scopes}
                </span>
              </span>
              <ArrowRight
                aria-hidden="true"
                className="size-5 transition-transform duration-150 group-hover:translate-x-1 group-focus-visible:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-focus-visible:translate-x-0"
              />
            </a>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground mt-4 text-xs">
        We store your name, avatar and user id from GitHub or Google. Your name
        and avatar are public when you comment.{" "}
        <Link href="/privacy" className="hover:text-foreground underline">
          Privacy
        </Link>
      </p>
    </section>
  );
}
