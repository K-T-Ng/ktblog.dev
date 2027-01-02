"use client";

import { AdminListError } from "@/components/admin/admin-list-error";

export default function AdminCommentsError({ retry }: { retry: () => void }) {
  return <AdminListError title="Comments could not be loaded" retry={retry} />;
}
