"use client";

import { AdminListError } from "@/components/admin/admin-list-error";

export default function AdminAboutError({ retry }: { retry: () => void }) {
  return (
    <AdminListError title="The About page could not be loaded" retry={retry} />
  );
}
