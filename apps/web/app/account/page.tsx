import type { Metadata } from "next";
import { Suspense } from "react";

import { AccountPanel } from "@/components/account/account-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/require-user";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false },
};

async function Account() {
  return <AccountPanel user={await requireUser("/account")} />;
}

export default function AccountPage() {
  return (
    <section className="mx-auto max-w-xl">
      <p className="text-muted-foreground font-mono text-sm">~/account</p>
      <h1 className="font-heading text-4xl font-extrabold tracking-tight sm:text-5xl">
        Account
      </h1>
      <Suspense fallback={<Skeleton className="mt-8 h-22 w-full" />}>
        <Account />
      </Suspense>
    </section>
  );
}
