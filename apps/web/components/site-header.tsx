import { Moon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { AuthSlot, AuthSlotSkeleton } from "@/components/auth-slot";
import { NavLinks, NavList } from "@/components/nav-links";
import { ThemeMenu } from "@/components/theme-menu";

export function SiteHeader() {
  return (
    <header className="bg-background/88 sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center px-4 sm:h-16 sm:flex-nowrap">
        <div className="flex h-14 items-center sm:h-auto">
          <Link
            href="/"
            className="group font-heading flex items-center gap-2 text-lg font-extrabold"
          >
            <Moon
              aria-hidden="true"
              fill="currentColor"
              className="text-primary size-5 transition-transform motion-safe:group-hover:scale-110 motion-safe:group-hover:-rotate-[24deg]"
            />
            <span>
              ktblog<span className="text-primary">.dev</span>
            </span>
          </Link>
        </div>
        <div className="order-3 w-full pb-2 sm:order-none sm:ml-auto sm:w-auto sm:pb-0">
          <Suspense fallback={<NavList pathname={null} />}>
            <NavLinks />
          </Suspense>
        </div>
        <div className="ml-auto flex h-14 items-center gap-2 sm:ml-4 sm:h-auto">
          <div
            aria-hidden="true"
            className="bg-border hidden h-6 w-px sm:block"
          />
          <ThemeMenu />
          <div
            data-slot="auth"
            className="flex h-9 w-20 items-center justify-end"
          >
            <Suspense fallback={<AuthSlotSkeleton />}>
              <AuthSlot />
            </Suspense>
          </div>
        </div>
      </div>
    </header>
  );
}
