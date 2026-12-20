import Link from "next/link";

import { ThemeMenu } from "@/components/theme-menu";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/posts", label: "Posts" },
  { href: "/projects", label: "Projects" },
  { href: "/about", label: "About" },
] as const;

export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
        <Link href="/" className="font-heading font-extrabold">
          ktblog.dev
        </Link>
        <div className="flex items-center gap-4">
          <nav aria-label="Main">
            <ul className="flex gap-4 text-sm">
              {NAV_LINKS.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className="hover:underline">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <ThemeMenu />
        </div>
      </div>
    </header>
  );
}
