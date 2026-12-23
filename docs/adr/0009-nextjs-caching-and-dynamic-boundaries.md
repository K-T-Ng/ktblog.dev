# ADR 0009: Next.js caching and dynamic boundaries

- Status: Accepted

## Context

Pages are server-rendered from the API, but `pnpm build` runs without one. Public content can be a few minutes old; anything about the signed-in reader cannot be shared. Two defects came from these boundaries and from Base UI's defaults, and neither failed CI: an article page logged a prerender error for `Date.now()`, and the header Sign in link logged a Base UI console error.

## Decision

`cacheComponents` is on (`apps/web/next.config.ts`), so each piece of server work is prerendered, cached or dynamic.

- **Cached:** public API reads are `"use cache"` functions in `lib/api/` that set `cacheLife`. Posts use `POST_REVALIDATE_SECONDS` (300 seconds); projects revalidate after the same interval. Article rendering is cached with `POST_REVALIDATE_SECONDS` too, so it follows the post data.
- **Dynamic:** work that depends on the request sits in a component inside `<Suspense>` with the static shell around it. A list that must not be fetched at build time calls `await connection()` first. The current user is read with `cache: "no-store"` and is never cached.
- **Clock and randomness:** they are read only inside a cache scope or a dynamic component inside `<Suspense>`, because Next.js rejects an unstable value during prerender. This covers libraries too: Shiki calls `Date.now()` while highlighting, which is why `renderArticle` is called from a `"use cache"` function. The footer's copyright year is cached the same way.

Links are links, not Base UI buttons. For plain navigation, `buttonVariants()` styles `<Link>` or `<a>`. A Base UI `Button` assumes it renders a native `<button>`; `nativeButton={false}` is only for a component that must behave as a button while rendering another element, because it adds `role="button"`. Passing a real button to `render`, as `ThemeMenu` does for its trigger, needs no setting.

## Consequences

- A published or edited post or project can take about five minutes to appear.
- `pnpm build` does not need a running API, so it does not exercise request-time rendering; a clock read in the wrong place can pass it.
