# ADR 0009: Next.js caching and dynamic boundaries

- Status: Accepted

## Context

Pages are server-rendered from the API, but `pnpm build` runs without one. Public content is cached, but what the admin publishes or unpublishes must reach readers at once: a wrong article cannot stay public for minutes. Anything about the signed-in reader cannot be shared. Two defects came from these boundaries and from Base UI's defaults, and neither failed CI: an article page logged a prerender error for `Date.now()`, and the header Sign in link logged a Base UI console error.

## Decision

`cacheComponents` is on (`apps/web/next.config.ts`), so each piece of server work is prerendered, cached or dynamic.

- **Cached:** public API reads are `"use cache"` functions in `lib/api/` that set `cacheLife` and a cache tag: `posts`, `projects` or `about`. The tag is set before the request, so a cached "not found" carries it too. All of them revalidate after 5 minutes (300 seconds). Article rendering is cached with the same interval, so it follows the post data.
- **Immediate expiry:** after a publish, unpublish or project move succeeds, the browser calls an admin-only `POST` route handler that expires the tag with `revalidateTag(tag, { expire: 0 })`. After it, the next reader waits for fresh data instead of getting the old page. If that call fails, the editor says that readers may see the old version for up to 5 minutes and offers a retry.
  - **Protection:** the handler carries no CSRF token of the API. It checks for the admin, and compares the request's `Origin` with its host itself, refusing a missing or foreign one, because Next.js makes that comparison for server actions but not for route handlers.
  - **Why not a server action, which it replaces:** the browser cannot cancel one, so a timeout only stops waiting for it. Next.js runs a browser's actions one at a time, so Retry queues behind a hung one. And `updateTag`, which works only in a server action, re-renders the current admin page as part of the answer.
- **5-minute fallback:** revalidation by time stays as the safety net for an expiry that never happens, for example when the browser closes before the call.
- **Diagrams:** Mermaid diagrams are drawn on the server, inside `renderArticle` and before syntax highlighting, so they are cached and expired with the article like Shiki output. Readers download no Mermaid JavaScript, and light and dark themes switch through CSS variables without a redraw. The `mermaid` version is pinned exactly.
- **Dynamic:** work that depends on the request sits in a component inside `<Suspense>` with the static shell around it. A list that must not be fetched at build time calls `await connection()` first. The current user is read with `cache: "no-store"` and is never cached.
- **Likes and comments:** they depend on the reader, so they are read per request, with the reader's cookies and `no-store`, and are never cached. The one thing kept is the HTML rendered from a comment's text, memoised by that text in the web server's memory, so that a costly comment is not rendered again on every view; the reads themselves are not cached. The article around them stays cached.
- **Clock and randomness:** they are read only inside a cache scope or a dynamic component inside `<Suspense>`, because Next.js rejects an unstable value during prerender. This covers libraries too: Shiki calls `Date.now()` while highlighting, which is why `renderArticle` is called from a `"use cache"` function. The footer's copyright year is cached the same way.

Links are links, not Base UI buttons. For plain navigation, `buttonVariants()` styles `<Link>` or `<a>`. A Base UI `Button` assumes it renders a native `<button>`; `nativeButton={false}` is only for a component that must behave as a button while rendering another element, because it adds `role="button"`. Passing a real button to `render`, as `ThemeMenu` does for its trigger, needs no setting.

## Consequences

- A publish, unpublish or project move takes effect for the next request. When the expiry call fails or never happens, it can take about five minutes.
- A page already open in a reader's browser does not change until they navigate or reload.
- The expiry does not clear the browser cache of the admin's own tab, as `updateTag` did: a route handler leaves prefetched pages and those kept for back/forward navigation. After a publish or unpublish, going to a public page from that tab can show the old copy until it goes stale or the page is reloaded. This is accepted: the server's copy is already expired, and a reload shows it.
- Writes go from the browser to the API and the expiry is a second step. Publishing through a server action (the CSRF token would have to be relayed, and there would be two ways to write) and a call from Spring to Next.js after the commit (an internal endpoint, a shared secret and its own retry) were rejected.
- Diagram labels use Mermaid's own font, because it measures text with those font metrics; another font could overflow the boxes. Drawing in the reader's browser was rejected: it ships Mermaid to readers and shows errors only to them.
- `pnpm build` does not need a running API, so it does not exercise request-time rendering; a clock read in the wrong place can pass it.
