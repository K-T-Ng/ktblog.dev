"use client";

import { AdminListError } from "@/components/admin/admin-list-error";

export default function AccountError({ retry }: { retry: () => void }) {
  return <AdminListError title="Account could not be loaded" retry={retry} />;
}
