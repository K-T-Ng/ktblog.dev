"use client";

import { AdminListError } from "@/components/admin/admin-list-error";

export default function AdminProjectsError({ retry }: { retry: () => void }) {
  return <AdminListError title="Projects could not be loaded" retry={retry} />;
}
