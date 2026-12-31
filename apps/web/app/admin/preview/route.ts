import { refuseNonAdmin } from "@/lib/auth/refuse-non-admin";
import { renderArticle } from "@/lib/markdown";

// The longest body the API stores.
const MAX_LENGTH = 200_000;

async function markdownOf(request: Request): Promise<string | null> {
  try {
    const { markdown } = await request.json();
    return typeof markdown === "string" && markdown.length <= MAX_LENGTH
      ? markdown
      : null;
  } catch {
    return null;
  }
}

/**
 * The editor's preview: the public page's rendering of unsaved Markdown. It
 * changes nothing, so it needs no CSRF token.
 */
export async function POST(request: Request): Promise<Response> {
  const refusal = await refuseNonAdmin();
  if (refusal) return refusal;
  const markdown = await markdownOf(request);
  if (markdown === null) return new Response(null, { status: 400 });

  const { html, diagramErrors } = await renderArticle(markdown);
  return Response.json(
    { html, diagramErrors },
    { headers: { "Cache-Control": "no-store" } },
  );
}
