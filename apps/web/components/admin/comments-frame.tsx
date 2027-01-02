import Link from "next/link";
import type { ReactNode } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { fetchCommentSettings } from "@/lib/api/admin";

import { AdminListHeader } from "./admin-list-header";
import { PauseSwitch } from "./pause-switch";

const VIEWS = [
  { href: "/admin/comments", label: "All comments" },
  { href: "/admin/comments/bans", label: "Banned users" },
] as const;

/** What the views of `/admin/comments` share: the pause and the way between them. */
export async function CommentsFrame({
  view,
  returnPath,
  children,
}: {
  view: (typeof VIEWS)[number]["label"];
  returnPath: string;
  children: ReactNode;
}) {
  const { paused } = await fetchCommentSettings();

  return (
    <>
      <AdminListHeader current="comments">
        <PauseSwitch paused={paused} returnPath={returnPath} />
      </AdminListHeader>
      {paused ? (
        <Alert role="status" className="mb-4">
          <AlertDescription>
            Comments are paused. Readers can still read, like and delete.
          </AlertDescription>
        </Alert>
      ) : null}
      <nav aria-label="Comments" className="mb-2 flex gap-4 border-b text-sm">
        {VIEWS.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={label === view ? "page" : undefined}
            className="text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-primary -mb-px border-b-2 border-transparent pb-2"
          >
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </>
  );
}
