import Link from "next/link";
import { GithubIcon, InstagramIcon } from "@/components/brand-icons";
import { site } from "@/lib/site";

const SOCIAL_LINKS = [
  { label: "GitHub", href: site.social.github, Icon: GithubIcon },
  { label: "Instagram", href: site.social.instagram, Icon: InstagramIcon },
] as const;

async function CopyrightYear() {
  "use cache";
  return new Date().getFullYear();
}

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="text-muted-foreground mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm">
        <p>
          © <CopyrightYear /> {site.owner} · Code{" "}
          <span className="font-mono">MIT</span> · Articles{" "}
          <span className="font-mono">CC BY 4.0</span> ·{" "}
          <Link href="/privacy" className="hover:text-foreground underline">
            Privacy
          </Link>
        </p>
        <ul className="flex items-center gap-4">
          {SOCIAL_LINKS.map(({ label, href, Icon }) => (
            <li key={label}>
              <a
                href={href}
                aria-label={label}
                className="hover:text-foreground [&_svg]:size-5"
              >
                <Icon />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
