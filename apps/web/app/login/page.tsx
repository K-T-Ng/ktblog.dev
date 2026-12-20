import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { LoginPanel } from "@/components/login-panel";
import { getCurrentUser } from "@/lib/auth/current-user";
import { safeReturnPath } from "@/lib/return-path";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false },
};

type SearchParams = Promise<{
  next?: string | string[];
  error?: string | string[];
}>;

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

async function LoginContent({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const params = await searchParams;
  const next = first(params.next);

  if (await getCurrentUser()) {
    redirect(safeReturnPath(next));
  }

  return <LoginPanel next={next} error={first(params.error)} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <div className="py-8 sm:py-16">
      <Suspense>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
