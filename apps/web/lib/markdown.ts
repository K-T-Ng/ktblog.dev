import rehypeShiki from "@shikijs/rehype";
import type { Element, Root } from "hast";
import { toString } from "hast-util-to-string";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { createCssVariablesTheme } from "shiki";
import { unified, type Plugin } from "unified";
import { visit } from "unist-util-visit";
import { buttonVariants } from "@/components/ui/button";

const WORDS_PER_MINUTE = 200;
const NO_LINE_NUMBER_LANGUAGES = new Set(["text", "plaintext", "txt"]);

type ArticleHeading = { id: string; text: string; depth: 2 | 3 };

export type RenderedArticle = {
  html: string;
  headings: ArticleHeading[];
  readingMinutes: number;
};

type ArticleData = { headings: ArticleHeading[]; words: number };

const cssVariablesTheme = createCssVariablesTheme({
  name: "css-variables",
  variablePrefix: "--shiki-",
  fontStyle: true,
});

function sectionDepth(node: Element): 2 | 3 | null {
  if (node.tagName === "h2") return 2;
  if (node.tagName === "h3") return 3;
  return null;
}

// Counts the words a reader reads: all text of the document, code included.
const collectWords: Plugin<[], Root> = () => (tree, file) => {
  const text = toString(tree).trim();
  (file.data as Partial<ArticleData>).words = text
    ? text.split(/\s+/).length
    : 0;
};

// Runs after rehype-slug so the listed ids are exactly the rendered ones.
const collectHeadings: Plugin<[], Root> = () => (tree, file) => {
  const headings: ArticleHeading[] = [];
  visit(tree, "element", (node) => {
    const depth = sectionDepth(node);
    if (depth && typeof node.properties.id === "string") {
      headings.push({ id: node.properties.id, text: toString(node), depth });
    }
  });
  (file.data as Partial<ArticleData>).headings = headings;
};

const addHeadingAnchors: Plugin<[], Root> = () => (tree) => {
  visit(tree, "element", (node) => {
    if (!sectionDepth(node) || typeof node.properties.id !== "string") return;
    node.children.push({
      type: "element",
      tagName: "a",
      properties: {
        href: `#${node.properties.id}`,
        ariaLabel: "Link to section",
        className: [
          "heading-anchor",
          "text-primary",
          "ml-2",
          "no-underline",
          "opacity-0",
          "hover:opacity-100",
          "focus-visible:opacity-100",
          "group-hover:opacity-100",
        ],
      },
      children: [{ type: "text", value: "#" }],
    });
    node.properties.className = ["group"];
  });
};

function text(value: string): Element["children"][number] {
  return { type: "text", value };
}

function dot(filled: boolean): Element {
  return {
    type: "element",
    tagName: "span",
    properties: {
      className: [
        "size-2.5",
        "rounded-full",
        "border",
        filled ? "bg-primary border-primary" : "border-muted-foreground/60",
      ],
    },
    children: [],
  };
}

function codeWindow(pre: Element, language: string): Element {
  const bar: Element = {
    type: "element",
    tagName: "div",
    properties: { className: ["window-bar"] },
    children: [
      {
        type: "element",
        tagName: "span",
        properties: { className: ["flex", "gap-1.5"], ariaHidden: "true" },
        children: [dot(false), dot(false), dot(true)],
      },
      {
        type: "element",
        tagName: "span",
        properties: {
          "data-slot": "code-window-lang",
          className: ["text-muted-foreground", "font-mono", "text-xs"],
        },
        children: [text(language)],
      },
      {
        type: "element",
        tagName: "button",
        properties: {
          type: "button",
          "data-copy": "",
          className: [
            buttonVariants({ variant: "ghost", size: "xs" }),
            "ml-auto",
          ],
        },
        children: [text("copy")],
      },
    ],
  };
  return {
    type: "element",
    tagName: "div",
    properties: { className: ["code-window"] },
    children: [bar, pre],
  };
}

export async function renderArticle(
  markdown: string,
): Promise<RenderedArticle> {
  const file = await unified()
    .use(remarkParse)
    .use(remarkRehype)
    .use(collectWords)
    .use(rehypeSlug)
    .use(collectHeadings)
    .use(addHeadingAnchors)
    .use(rehypeShiki, {
      theme: cssVariablesTheme,
      fallbackLanguage: "text",
      transformers: [
        {
          pre(node) {
            const language = String(this.options.lang || "text");
            const lineCount = this.source.replace(/\n$/, "").split("\n").length;
            const numbered =
              lineCount > 1 && !NO_LINE_NUMBER_LANGUAGES.has(language);
            node.properties["data-line-numbers"] = String(numbered);
            node.properties["data-language"] = language;
          },
        },
      ],
    })
    .use(() => (tree: Root) => {
      visit(tree, "element", (node, index, parent) => {
        if (node.tagName !== "pre" || !parent || index === undefined) return;
        // Shiki skips blocks without a language; give them the same frame.
        if (node.properties["data-language"] === undefined) {
          node.properties["data-language"] = "text";
          node.properties["data-line-numbers"] = "false";
        }
        parent.children[index] = codeWindow(
          node,
          String(node.properties["data-language"]),
        );
        return "skip";
      });
    })
    .use(rehypeStringify)
    .process(markdown);

  const { headings = [], words = 0 } = file.data as Partial<ArticleData>;
  return {
    html: String(file),
    headings,
    readingMinutes: Math.max(1, Math.ceil(words / WORDS_PER_MINUTE)),
  };
}
