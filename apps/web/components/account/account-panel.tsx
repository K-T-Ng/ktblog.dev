import Link from "next/link";

import { DeleteAccount } from "@/components/account/delete-account";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { CurrentUser } from "@/lib/auth/current-user";
import { initials } from "@/lib/initials";
import { PROVIDER_NAMES } from "@/lib/provider-names";

/** What `/account` shows of the signed-in user. */
export function AccountPanel({ user }: { user: CurrentUser }) {
  const providerName = PROVIDER_NAMES[user.provider];

  return (
    <>
      <Card className="mt-8">
        <CardContent className="flex items-center gap-4">
          <Avatar className="size-14">
            {user.avatarUrl ? (
              <AvatarImage src={user.avatarUrl} alt="" />
            ) : null}
            <AvatarFallback aria-hidden="true">
              {initials(user.displayName)}
            </AvatarFallback>
          </Avatar>
          <div>
            <p className="font-heading flex items-center gap-2 text-lg font-bold">
              {user.displayName}
              {user.admin ? <Badge>Admin</Badge> : null}
            </p>
            <p className="text-muted-foreground font-mono text-xs">
              via {providerName}
            </p>
          </div>
        </CardContent>
      </Card>
      <p className="text-muted-foreground mt-3 text-sm">
        Name and avatar come from {providerName} and are updated each time you
        sign in.
      </p>
      <h2 className="font-heading mt-10 text-2xl font-bold tracking-tight">
        Delete account
      </h2>
      {user.admin ? (
        <p className="text-muted-foreground mt-2">
          The admin account cannot be deleted here.
        </p>
      ) : (
        <>
          <p className="text-muted-foreground mt-2">
            Removes your name, your likes and the text of all your comments.
            This cannot be undone.{" "}
            <Link
              href="/privacy"
              className="text-primary underline underline-offset-4"
            >
              Privacy
            </Link>
          </p>
          <div className="mt-4">
            <DeleteAccount providerName={providerName} />
          </div>
        </>
      )}
    </>
  );
}
