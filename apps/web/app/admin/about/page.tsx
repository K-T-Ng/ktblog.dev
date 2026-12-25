import type { Metadata } from "next";
import { Suspense } from "react";

import { AboutEditor } from "@/components/admin/about-editor";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { AdminTabs } from "@/components/admin/admin-list-header";
import { fetchAdminAbout } from "@/lib/api/admin";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = {
  title: "Edit About",
  robots: { index: false },
};

// Nothing of the admin area is rendered before the access rule has passed.
async function AdminAbout() {
  await requireAdmin("/admin/about");
  const about = await fetchAdminAbout();

  return (
    <>
      <div className="mb-2">
        <AdminTabs current="about" />
      </div>
      <AboutEditor key={about.id} about={about} />
    </>
  );
}

export default function AdminAboutPage() {
  return (
    <section>
      <Suspense fallback={<AdminListSkeleton label="Loading About…" />}>
        <AdminAbout />
      </Suspense>
    </section>
  );
}
