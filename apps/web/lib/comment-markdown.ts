import rehypeShiki from "@shikijs/rehype";
import type { Root as HastRoot } from "hast";
import type { Root, RootContent } from "mdast";
import { gfmAutolinkLiteralFromMarkdown } from "mdast-util-gfm-autolink-literal";
import { gfmAutolinkLiteral } from "micromark-extension-gfm-autolink-literal";
import rehypeStringify from "rehype-stringify";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified, type Plugin, type Processor } from "unified";
import { SKIP, visit } from "unist-util-visit";
import { cssVariablesTheme } from "./shiki-theme";
import { hasProtocol } from "./url";

const LINK_PROTOCOLS = new Set(["http:", "https:"]);
const LINK_REL = ["nofollow", "ugc", "noopener"];

// Only what a comment may use is parsed: no remark-gfm, so tables, task lists and
// strikethrough stay text, and so does HTML.
const commentSyntax: Plugin<[], Root> = function () {
  const data = (this as unknown as Processor).data();
  (data.micromarkExtensions ??= []).push(gfmAutolinkLiteral(), {
    disable: { null: ["htmlFlow", "htmlText"] },
  });
  (data.fromMarkdownExtensions ??= []).push(gfmAutolinkLiteralFromMarkdown());
};

const plainText = (value: string): RootContent => ({ type: "text", value });

const restrictSyntax: Plugin<[], Root> = () => (tree, file) => {
  const source = String(file);
  const asTyped = ({ position }: RootContent) =>
    source.slice(position?.start.offset, position?.end.offset);

  visit(tree, (node, index, parent) => {
    if (!parent || index === undefined || node.type === "root") return;
    if (node.type === "heading") {
      parent.children[index] = { type: "paragraph", children: node.children };
    } else if (node.type === "image" || node.type === "imageReference") {
      parent.children[index] = plainText(node.alt ?? "");
    } else if (node.type === "definition" && node.identifier.startsWith("^")) {
      // Without footnotes, `[^1]: note` would define a link and vanish.
      parent.children[index] = {
        type: "paragraph",
        children: [{ type: "text", value: asTyped(node) }],
      };
    } else if (
      node.type === "linkReference" &&
      node.identifier.startsWith("^")
    ) {
      parent.children[index] = plainText(asTyped(node));
      return SKIP;
    } else if (
      // A bare `www.` address is not an http address: it stays text.
      node.type === "link" &&
      source.startsWith("www.", node.position?.start.offset)
    ) {
      parent.children.splice(index, 1, ...node.children);
      return index;
    }
  });
};

const keepLineBreaks: Plugin<[], Root> = () => (tree) => {
  visit(tree, "text", (node, index, parent) => {
    if (!parent || index === undefined || !node.value.includes("\n")) return;
    const lines = node.value
      .split("\n")
      .flatMap((line, at) =>
        at === 0
          ? [plainText(line)]
          : [{ type: "break" } as const, plainText(line)],
      );
    parent.children.splice(
      index,
      1,
      ...(lines as (typeof parent.children)[number][]),
    );
    return index + lines.length;
  });
};

// Only absolute http(s) stays a link; a relative one would point into this site.
const restrictLinks: Plugin<[], HastRoot> = () => (tree) => {
  visit(tree, "element", (node, index, parent) => {
    if (node.tagName !== "a" || !parent || index === undefined) return;
    const href = String(node.properties.href ?? "");
    if (/^https?:\/\//i.test(href) && hasProtocol(href, LINK_PROTOCOLS)) {
      node.properties.rel = LINK_REL;
      return;
    }
    parent.children.splice(index, 1, ...node.children);
    return index;
  });
};

/** The HTML of a comment, limited to the Markdown of §3.4 of the reader interaction spec. */
export async function renderComment(markdown: string): Promise<string> {
  const file = await unified()
    .use(remarkParse)
    .use(commentSyntax)
    .use(restrictSyntax)
    .use(keepLineBreaks)
    .use(remarkRehype)
    .use(restrictLinks)
    .use(rehypeShiki, {
      theme: cssVariablesTheme,
      fallbackLanguage: "text",
    })
    .use(rehypeStringify)
    .process(markdown);
  return String(file);
}
