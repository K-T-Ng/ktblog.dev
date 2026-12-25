import { cacheLife } from "next/cache";
import { renderArticle } from "./markdown";
import { REVALIDATE_SECONDS } from "./api/revalidate";

// Shiki calls Date.now(), which Next rejects during prerender outside a cache scope.
export async function renderCachedArticle(markdown: string) {
  "use cache";
  cacheLife({ revalidate: REVALIDATE_SECONDS });
  return renderArticle(markdown);
}
