import { site } from "@/lib/site";
import { GithubIcon, InstagramIcon } from "./brand-icons";
import { buttonVariants } from "./ui/button";

const STAR_COUNT = 40;
const GOLDEN_RATIO = 0.618033988749895;

// Deterministic pseudo-random layout: the same markup on every render.
const stars = Array.from({ length: STAR_COUNT }, (_, index) => ({
  left: ((index * GOLDEN_RATIO * 100) % 100).toFixed(1),
  top: ((index * GOLDEN_RATIO * GOLDEN_RATIO * 137) % 100).toFixed(1),
  delay: ((index * GOLDEN_RATIO * 3.6) % 3.6).toFixed(2),
}));

export function IntroBand() {
  return (
    <section className="relative overflow-hidden border-b py-16 md:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {stars.map((star, index) => (
          <span
            key={index}
            data-star
            className="bg-star animate-twinkle absolute size-0.5 rounded-full motion-reduce:animate-none"
            style={{
              left: `${star.left}%`,
              top: `${star.top}%`,
              animationDelay: `${star.delay}s`,
            }}
          />
        ))}
      </div>
      <div className="relative">
        <p className="text-muted-foreground font-mono text-sm">
          ~/ktblog.dev $ whoami
        </p>
        <h1 className="font-heading mt-2 text-5xl font-extrabold tracking-tight md:text-6xl">
          {site.owner}
        </h1>
        <p className="text-muted-foreground mt-4 max-w-xl text-lg">
          {site.tagline}
          <span
            aria-hidden="true"
            className="animate-blink text-primary ml-0.5 motion-reduce:animate-none"
          >
            _
          </span>
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href={site.social.github}
            rel="noopener noreferrer"
            className={buttonVariants({ size: "lg" })}
          >
            <GithubIcon />
            GitHub
          </a>
          <a
            href={site.social.instagram}
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            <InstagramIcon />
            Instagram
          </a>
        </div>
      </div>
    </section>
  );
}
