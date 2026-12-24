import type { Element, Root } from "hast";
import { fromHtml } from "hast-util-from-html";
import { toString } from "hast-util-to-string";
import { createMermaid, MermaidError } from "mermaid";
import type { ShikiTransformer } from "shiki";
import type { Plugin } from "unified";
import { visit } from "unist-util-visit";

// "base" derives its colours from the variables that globals.css sets on .diagram.
const mermaid = createMermaid();
mermaid.initialize({ theme: "base" });
const ERROR_LINE_META = "diagram-error-line=";

export type DiagramError = { line: number; message: string };

// A diagram is shrunk to fit narrow screens, but its text must stay readable.
const SMALLEST_SCALE = 0.8;

export function isDiagramCode(node: Element): boolean {
  const { className } = node.properties;
  return Array.isArray(className) && className.includes("language-mermaid");
}

// Chart series are numbered without limit and CSS cannot cycle over a number in a
// class name, so each also gets one of the few colours of globals.css.
const SERIES_CLASS = /^(?:radarCurve|radarLegendBox|bar-plot|line-plot)-(\d+)$/;
const SERIES_COLOURS = 6;

function cycleSeriesColours(svg: Element): void {
  visit(svg, "element", ({ properties: { className } }) => {
    if (!Array.isArray(className)) return;
    const series = className
      .map((name) => SERIES_CLASS.exec(String(name)))
      .find(Boolean);
    if (series) className.push(`series-${Number(series[1]) % SERIES_COLOURS}`);
  });
}

// role="img" hides the labels from screen readers, so it stays only where the
// author named the drawing with accTitle.
function exposeLabels(svg: Element): void {
  if (svg.properties.ariaLabelledBy) return;
  delete svg.properties.role;
  delete svg.properties.ariaRoleDescription;
}

// The code element of a fenced mermaid block, if this is one.
function diagramCode(pre: Element): Element | null {
  const [code] = pre.children;
  if (pre.tagName !== "pre" || code?.type !== "element") return null;
  return isDiagramCode(code) ? code : null;
}

async function draw(source: string, id: string): Promise<Element> {
  const { svg, width } = await mermaid.render(id, source);
  const children = fromHtml(svg, { fragment: true }).children as Element[];
  const [root] = children;
  exposeLabels(root);
  cycleSeriesColours(root);
  root.properties.style = `${String(root.properties.style)};min-width:${width * SMALLEST_SCALE}px`;
  return {
    type: "element",
    tagName: "div",
    properties: {
      className: ["diagram"],
      role: "group",
      ariaLabel: "Diagram",
      tabIndex: 0,
    },
    children,
  };
}

// Line (within the diagram source) and text of a Mermaid failure. Anything else
// is a defect of the library, whose message is not for readers.
function describeFailure(error: unknown) {
  if (!(error instanceof MermaidError)) {
    console.warn("Mermaid failed to draw a diagram", error);
    return { line: 1, column: 1, message: "Mermaid could not read it." };
  }
  const { line = 1, column = 1, shortMessage } = error;
  return { line, column, message: shortMessage };
}

// The source stays a code block, which is highlighted and framed like any other.
function brokenDiagram(
  pre: Element,
  code: Element,
  { line, column, message }: ReturnType<typeof describeFailure>,
): Element {
  // Shiki reads this before properties.metastring, which holds the fence's words.
  const meta = `${ERROR_LINE_META}${line}`;
  code.data = { ...code.data, meta } as Element["data"];
  const text = `This diagram cannot be drawn. Line ${line}, column ${column}: ${message}`;
  return {
    type: "element",
    tagName: "div",
    properties: { className: ["diagram-error"] },
    children: [
      {
        type: "element",
        tagName: "p",
        properties: {},
        children: [{ type: "text", value: text }],
      },
      pre,
    ],
  };
}

// Draws every mermaid block on the server, so readers get no Mermaid code. One
// that cannot be drawn is reported in file.data.diagramErrors.
export const drawDiagrams: Plugin<[], Root> = () => async (tree, file) => {
  const blocks: {
    pre: Element;
    code: Element;
    index: number;
    parent: Root | Element;
  }[] = [];
  visit(tree, "element", (node, index, parent) => {
    const code = diagramCode(node);
    if (!code || !parent || index === undefined) return;
    blocks.push({ pre: node, code, index, parent });
  });

  const errors: DiagramError[] = [];
  for (const [number, { pre, code, index, parent }] of blocks.entries()) {
    const source = toString(code);
    try {
      // Heading slugs are lowercase, so the capital keeps the ids apart.
      const id = `mermaidDiagram-${number + 1}`;
      parent.children[index] = await draw(source, id);
    } catch (error) {
      const failure = source.trim()
        ? describeFailure(error)
        : { line: 1, column: 1, message: "The diagram is empty." };
      // The fence is the line above the first line of the source.
      const fence = pre.position?.start.line ?? 0;
      errors.push({ line: fence + failure.line, message: failure.message });
      parent.children[index] = brokenDiagram(pre, code, failure);
    }
  }
  (file.data as { diagramErrors?: DiagramError[] }).diagramErrors = errors;
};

// Marks the source line that the error of a broken diagram points at.
export const highlightDiagramError: ShikiTransformer = {
  line(node, line) {
    if (this.options.meta?.__raw === `${ERROR_LINE_META}${line}`) {
      this.addClassToHast(node, "highlighted");
    }
  },
};
