import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import type { Root as HastRoot } from "hast";
import type { Link, Paragraph, Root, RootContent } from "mdast";
import { gfmAutolinkLiteralFromMarkdown } from "mdast-util-gfm-autolink-literal";
import { gfmAutolinkLiteral } from "micromark-extension-gfm-autolink-literal";
import rehypeStringify from "rehype-stringify";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import {
  bundledLanguagesInfo,
  createHighlighter,
  type Highlighter,
} from "shiki";
import { unified, type Plugin, type Processor } from "unified";
import { SKIP, visit } from "unist-util-visit";
import { cssVariablesTheme } from "./shiki-theme";
import { hasProtocol } from "./url";

const LINK_PROTOCOLS = new Set(["http:", "https:"]);
const LINK_REL = ["nofollow", "ugc", "noopener"];

// Anyone who signs in writes the input, and it is rendered on the server's only
// thread, so what a comment can ask for is bounded.
// Deeper trees overflow the stack of the recursive steps.
const MAX_DEPTH = 32;
// Some grammars take seconds on a short hostile line (cpp, csharp, markdown, vue):
// add a language only after timing it. The others show as plain code.
const LANGUAGES = [
  ...["c", "css", "diff", "docker", "go", "graphql", "groovy", "hcl"],
  ...["html", "ini", "java", "javascript", "json", "jsx", "kotlin", "lua"],
  ...["make", "nginx", "properties", "python", "ruby", "rust", "scala"],
  ...["shellscript", "sql", "swift", "toml", "tsx", "typescript", "xml"],
  "yaml",
];
const HIGHLIGHTED_NAMES = new Set(
  bundledLanguagesInfo
    .filter(({ id }) => LANGUAGES.includes(id))
    .flatMap(({ id, aliases = [] }) => [id, ...aliases]),
);
const HIGHLIGHT_LIMITS = {
  tokenizeMaxLineLength: 500,
  tokenizeTimeLimit: 50,
};
// What is left of a hostile comment's cost is then paid once, not on every view.
const MAX_CACHED = 500;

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

// A `www.` address typed without `http://` is not an http address: it stays text.
// Decided by the link's own text, as both forms get the same URL.
function isBareWww({ children: [label] }: Link): boolean {
  return label?.type === "text" && label.value.startsWith("www.");
}

// A definition no link uses is text the reader typed, as in `[Note]: fixed`.
function definitionAsTyped(typed: string): RootContent {
  const paragraph: Paragraph = {
    type: "paragraph",
    children: [{ type: "text", value: typed }],
  };
  for (const linkAddresses of gfmAutolinkLiteralFromMarkdown().transforms ??
    []) {
    linkAddresses({ type: "root", children: [paragraph] });
  }
  paragraph.children = paragraph.children.flatMap((child) =>
    child.type === "link" && isBareWww(child) ? child.children : [child],
  );
  return paragraph;
}

const restrictSyntax: Plugin<[], Root> = () => (tree, file) => {
  const source = String(file);
  const asTyped = ({ position }: RootContent) =>
    source.slice(position?.start.offset, position?.end.offset);

  // Identifiers that links refer to. `[^1]` is a footnote, not a link.
  const unresolved = new Set<string>();
  visit(tree, (node) => {
    if (
      (node.type === "linkReference" || node.type === "imageReference") &&
      !node.identifier.startsWith("^")
    ) {
      unresolved.add(node.identifier);
    }
  });

  visit(tree, (node, index, parent) => {
    if (!parent || index === undefined || node.type === "root") return;
    if (node.type === "heading") {
      parent.children[index] = { type: "paragraph", children: node.children };
    } else if (node.type === "image" || node.type === "imageReference") {
      parent.children[index] = plainText(node.alt ?? "");
    } else if (node.type === "definition") {
      // The first definition of an identifier is the one its links use.
      if (!unresolved.delete(node.identifier)) {
        parent.children[index] = definitionAsTyped(asTyped(node));
        return SKIP;
      }
    } else if (
      node.type === "linkReference" &&
      node.identifier.startsWith("^")
    ) {
      parent.children[index] = plainText(asTyped(node));
      return SKIP;
    } else if (
      node.type === "link" &&
      isBareWww(node) &&
      // `[www.…](…)` is a link the reader wrote.
      source.charAt(node.position?.start.offset ?? -1) !== "["
    ) {
      parent.children.splice(index, 1, ...node.children);
      return index;
    } else if (node.type === "code" && node.lang) {
      if (!HIGHLIGHTED_NAMES.has(node.lang)) node.lang = "text";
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

// Without recursion: this is what guards the recursive steps.
function isTooDeep(tree: Root): boolean {
  const pending: [Root | RootContent, number][] = [[tree, 0]];
  for (let next = pending.pop(); next; next = pending.pop()) {
    const [node, depth] = next;
    if (depth > MAX_DEPTH) return true;
    if ("children" in node) {
      for (const child of node.children) pending.push([child, depth + 1]);
    }
  }
  return false;
}

function paragraphAsTyped(typed: string): string {
  return unified()
    .use(rehypeStringify)
    .stringify({
      type: "root",
      children: [
        {
          type: "element",
          tagName: "p",
          properties: {},
          children: typed.split("\n").flatMap((line, at) => [
            ...(at === 0
              ? []
              : [
                  {
                    type: "element" as const,
                    tagName: "br",
                    properties: {},
                    children: [],
                  },
                ]),
            { type: "text" as const, value: line },
          ]),
        },
      ],
    });
}

// Not Shiki's shared instance: articles load every grammar into it, and the
// embedded ones make `ts` and others many times slower on a hostile line.
let highlighter: Promise<Highlighter> | undefined;

async function render(markdown: string): Promise<string> {
  highlighter ??= createHighlighter({
    themes: [cssVariablesTheme],
    langs: LANGUAGES,
  });
  const processor = unified()
    .use(remarkParse)
    .use(commentSyntax)
    .use(restrictSyntax)
    .use(keepLineBreaks)
    .use(remarkRehype)
    .use(restrictLinks)
    .use(rehypeShikiFromHighlighter, await highlighter, {
      theme: cssVariablesTheme,
      fallbackLanguage: "text",
      ...HIGHLIGHT_LIMITS,
    })
    .use(rehypeStringify);

  const tree = processor.parse(markdown);
  if (isTooDeep(tree)) return paragraphAsTyped(markdown);
  // Not `process`: it loses what a step throws after an async one, and then
  // never settles.
  return processor.stringify(processor.runSync(tree, markdown));
}

const cache = new Map<string, string>();

/**
 * The HTML of a comment, limited to the Markdown of §3.4 of the reader
 * interaction spec. A comment that cannot be rendered shows as typed.
 */
export async function renderComment(markdown: string): Promise<string> {
  const cached = cache.get(markdown);
  if (cached !== undefined) return cached;

  try {
    const html = await render(markdown);
    if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value!);
    cache.set(markdown, html);
    return html;
  } catch (error) {
    // The name only: a message could quote the comment.
    console.error("Could not render a comment", (error as Error).name);
    return paragraphAsTyped(markdown);
  }
}
