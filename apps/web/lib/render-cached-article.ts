import { cacheLife } from "next/cache";
import { renderArticle } from "./markdown";

const RENDER_REVALIDATE_SECONDS = 300;

// Shiki calls Date.now(), which Next rejects during prerender outside a cache scope.
export async function renderCachedArticle(markdown: string) {
  "use cache";
  cacheLife({ revalidate: RENDER_REVALIDATE_SECONDS });
  return renderArticle(markdown);
}
