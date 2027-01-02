"use client";

import { AdminListError } from "@/components/admin/admin-list-error";

export default function AdminBansError({ retry }: { retry: () => void }) {
  return (
    <AdminListError title="Banned users could not be loaded" retry={retry} />
  );
}
