import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { BanList, bansPagePath } from "@/components/admin/ban-list";
import { CommentsFrame } from "@/components/admin/comments-frame";
import { requireAdmin } from "@/lib/auth/require-admin";
import { isPageNumberAllowed, parsePageNumber } from "@/lib/page-number";

export const metadata: Metadata = {
  title: "Admin banned users",
  robots: { index: false },
};

const skeleton = <AdminListSkeleton label="Loading banned users…" />;

type SearchParams = PageProps<"/admin/comments/bans">["searchParams"];

// Nothing of the admin area is rendered before the access rule has passed.
async function AdminBans({ searchParams }: { searchParams: SearchParams }) {
  const page = parsePageNumber((await searchParams).page);
  const path = bansPagePath(page);
  await requireAdmin(path);
  if (!isPageNumberAllowed(page)) notFound();

  return (
    <CommentsFrame view="Banned users" returnPath={path}>
      <Suspense key={page} fallback={skeleton}>
        <BanList page={page} />
      </Suspense>
    </CommentsFrame>
  );
}

export default function AdminBansPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <section>
      <Suspense fallback={skeleton}>
        <AdminBans searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
