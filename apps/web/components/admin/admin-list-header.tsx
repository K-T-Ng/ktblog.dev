import Link from "next/link";
import type { ReactNode } from "react";

const SECTIONS = [
  { key: "posts", label: "Posts" },
  { key: "projects", label: "Projects" },
  { key: "about", label: "About" },
  { key: "comments", label: "Comments" },
] as const;

type Section = (typeof SECTIONS)[number]["key"];

/** The tabs between the parts of the admin area. */
export function AdminTabs({ current }: { current: Section }) {
  return (
    <nav
      aria-label="Admin"
      className="bg-muted inline-flex rounded-lg p-1 text-sm"
    >
      {SECTIONS.map(({ key, label }) => (
        <Link
          key={key}
          href={`/admin/${key}`}
          aria-current={key === current ? "page" : undefined}
          className="text-muted-foreground hover:text-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground rounded-md px-3 py-1 aria-[current=page]:font-medium"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** The top of an admin list page: where it is, the other lists, its actions. */
export function AdminListHeader({
  current,
  children,
}: {
  current: Section;
  children?: ReactNode;
}) {
  return (
    <>
      <p className="text-muted-foreground font-mono text-sm">
        ~/admin/{current}
      </p>
      <h1 className="font-heading text-4xl font-extrabold tracking-tight md:text-5xl">
        Admin
      </h1>
      <div className="my-6 flex flex-wrap items-center justify-between gap-3">
        <AdminTabs current={current} />
        {children}
      </div>
    </>
  );
}
