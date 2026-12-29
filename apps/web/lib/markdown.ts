import rehypeShiki from "@shikijs/rehype";
import type { Element, Root } from "hast";
import { toString } from "hast-util-to-string";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { createCssVariablesTheme } from "shiki";
import { unified, type Plugin } from "unified";
import { SKIP, visit } from "unist-util-visit";
import {
  drawDiagrams,
  highlightDiagramError,
  isDiagramCode,
  type DiagramError,
} from "./diagrams";
import { COPY_LABEL } from "./copy-feedback";

// Same classes as buttonVariants({ variant: "ghost", size: "xs" }) plus ml-auto; lib/ must not import components/.
const COPY_BUTTON_CLASSES =
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50 h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3 ml-auto";
const WORDS_PER_MINUTE = 200;
const NO_LINE_NUMBER_LANGUAGES = new Set(["text", "plaintext", "txt"]);

export type ArticleHeading = { id: string; text: string; depth: 2 | 3 };

export type RenderedArticle = {
  html: string;
  headings: ArticleHeading[];
  readingMinutes: number;
  diagramErrors: DiagramError[];
};

type ArticleData = {
  headings: ArticleHeading[];
  words: number;
  diagramErrors: DiagramError[];
};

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

const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);
// Only resolves relative URLs, which then count as https.
const RELATIVE_BASE = "https://relative.invalid/";

// URL reads a scheme as browsers do, whatever its case.
function isSafeUrl(url: string): boolean {
  return (
    URL.canParse(url, RELATIVE_BASE) &&
    SAFE_PROTOCOLS.has(new URL(url, RELATIVE_BASE).protocol)
  );
}

// Runs after drawDiagrams, whose drawings can hold links and images too.
const dropUnsafeUrls: Plugin<[], Root> = () => (tree) => {
  visit(tree, "element", ({ properties }) => {
    for (const name of ["href", "src", "xLinkHref"]) {
      const url = properties[name];
      if (typeof url === "string" && !isSafeUrl(url)) delete properties[name];
    }
  });
};

// The hidden heading of the footnotes is not a section of the article.
function isFootnotes(node: Element): boolean {
  return Boolean(node.properties.dataFootnotes);
}

function countWords(node: Root | Element): number {
  const text = toString(node).trim();
  return text ? text.split(/\s+/).length : 0;
}

// Counts the words a reader reads: all text of the document, code included,
// diagram source not.
const collectWords: Plugin<[], Root> = () => (tree, file) => {
  let words = countWords(tree);
  visit(tree, "element", (node) => {
    if (isDiagramCode(node)) words -= countWords(node);
  });
  (file.data as Partial<ArticleData>).words = words;
};

// Runs after rehype-slug so the listed ids are exactly the rendered ones.
const collectHeadings: Plugin<[], Root> = () => (tree, file) => {
  const headings: ArticleHeading[] = [];
  visit(tree, "element", (node) => {
    if (isFootnotes(node)) return SKIP;
    const depth = sectionDepth(node);
    if (depth && typeof node.properties.id === "string") {
      headings.push({ id: node.properties.id, text: toString(node), depth });
    }
  });
  (file.data as Partial<ArticleData>).headings = headings;
};

const addHeadingAnchors: Plugin<[], Root> = () => (tree) => {
  visit(tree, "element", (node) => {
    if (isFootnotes(node)) return SKIP;
    if (!sectionDepth(node) || typeof node.properties.id !== "string") return;
    node.children.push({
      type: "element",
      tagName: "a",
      properties: {
        href: `#${node.properties.id}`,
        ariaLabel: "Link to section",
        className: ["heading-anchor"],
      },
      children: [{ type: "text", value: "#" }],
    });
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
      className: ["window-dot", ...(filled ? ["window-dot-active"] : [])],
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
        properties: { className: ["window-dots"], ariaHidden: "true" },
        children: [dot(false), dot(false), dot(true)],
      },
      {
        type: "element",
        tagName: "span",
        properties: {
          "data-slot": "code-window-lang",
          className: ["window-label"],
        },
        children: [text(language)],
      },
      {
        type: "element",
        tagName: "button",
        properties: {
          type: "button",
          "data-copy": "",
          className: [COPY_BUTTON_CLASSES],
        },
        children: [text(COPY_LABEL)],
      },
    ],
  };
  return {
    type: "element",
    tagName: "figure",
    properties: { className: ["code-window"] },
    children: [bar, pre],
  };
}

// Shiki skips blocks without a language; they get the same frame.
const wrapCodeWindows: Plugin<[], Root> = () => (tree) => {
  visit(tree, "element", (node, index, parent) => {
    if (node.tagName !== "pre" || !parent || index === undefined) return;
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
};

// A task list checkbox has no <label>; without this it is announced unnamed.
const labelTaskCheckboxes: Plugin<[], Root> = () => (tree) => {
  visit(tree, "element", (node) => {
    if (node.tagName !== "input" || node.properties.type !== "checkbox") return;
    node.properties.ariaLabel = node.properties.checked ? "Done" : "Not done";
  });
};

// A wide table scrolls inside this box; focusable so the keyboard can scroll it.
const wrapTables: Plugin<[], Root> = () => (tree) => {
  visit(tree, "element", (node, index, parent) => {
    if (node.tagName !== "table" || !parent || index === undefined) return;
    parent.children[index] = {
      type: "element",
      tagName: "div",
      properties: {
        className: ["table-scroll"],
        role: "group",
        ariaLabel: "Table",
        tabIndex: 0,
      },
      children: [node],
    };
    return SKIP;
  });
};

export async function renderArticle(
  markdown: string,
): Promise<RenderedArticle> {
  const file = await unified()
    .use(remarkParse)
    // A single tilde is how readers write ranges, as in 5~10.
    .use(remarkGfm, { singleTilde: false })
    // The class is spelled out so Tailwind, which scans this file, emits it.
    .use(remarkRehype, { footnoteLabelProperties: { className: ["sr-only"] } })
    .use(collectWords)
    .use(drawDiagrams)
    .use(dropUnsafeUrls)
    .use(rehypeSlug)
    .use(collectHeadings)
    .use(addHeadingAnchors)
    .use(rehypeShiki, {
      theme: cssVariablesTheme,
      fallbackLanguage: "text",
      transformers: [
        highlightDiagramError,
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
    .use(wrapCodeWindows)
    .use(wrapTables)
    .use(labelTaskCheckboxes)
    .use(rehypeStringify)
    .process(markdown);

  const {
    headings = [],
    words = 0,
    diagramErrors = [],
  } = file.data as Partial<ArticleData>;
  return {
    html: String(file),
    headings,
    diagramErrors,
    readingMinutes: Math.max(1, Math.ceil(words / WORDS_PER_MINUTE)),
  };
}
