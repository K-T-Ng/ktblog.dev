"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";

export function SignInLink() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const next = search ? `${pathname}?${search}` : pathname;

  return (
    <Button
      variant="outline"
      size="sm"
      render={<Link href={`/login?next=${encodeURIComponent(next)}`} />}
    >
      Sign in
    </Button>
  );
}
