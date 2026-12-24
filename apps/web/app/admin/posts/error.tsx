"use client";

import { AdminListError } from "@/components/admin/admin-list-error";

export default function AdminPostsError({ retry }: { retry: () => void }) {
  return <AdminListError title="Posts could not be loaded" retry={retry} />;
}
