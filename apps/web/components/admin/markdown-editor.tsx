"use client";

import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import {
  Annotation,
  Compartment,
  EditorState,
  Transaction,
} from "@codemirror/state";
import { EditorView, lineNumbers } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { minimalSetup } from "codemirror";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { WindowFrame } from "@/components/window-frame";

const FEEDBACK_MS = 1200;

// Marks a change that brings in `value`, so that it is not reported back.
const fromProps = Annotation.define<boolean>();

const theme = EditorView.theme({
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.6" },
  // The editable area fills the box, so a click anywhere in it starts typing.
  ".cm-content, .cm-gutter": { minHeight: "60vh" },
  ".cm-content": { padding: "0.75rem 0" },
  // CodeMirror draws the cursor and selection itself, in light-theme colours.
  ".cm-cursor": { borderLeftColor: "var(--foreground)" },
  "&.cm-editor > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
    background: "color-mix(in oklab, var(--primary) 30%, transparent)",
  },
  ".cm-gutters": {
    backgroundColor: "transparent",
    color: "var(--muted-foreground)",
    border: "none",
  },
});

const highlighting = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.heading, color: "var(--primary)", fontWeight: "bold" },
    { tag: [tags.link, tags.url], color: "var(--secondary)" },
    { tag: tags.strong, fontWeight: "bold" },
    { tag: tags.emphasis, fontStyle: "italic" },
    { tag: tags.strikethrough, textDecoration: "line-through" },
    {
      tag: [tags.processingInstruction, tags.quote, tags.monospace],
      color: "var(--muted-foreground)",
    },
  ]),
);

// What the editable element says about itself, as it changes.
const access = (readOnly: boolean, errorId: string | undefined) => [
  EditorState.readOnly.of(readOnly),
  EditorView.contentAttributes.of({
    "aria-readonly": String(readOnly),
    ...(errorId ? { "aria-invalid": "true", "aria-describedby": errorId } : {}),
  }),
];

const atMost = (length: number) =>
  EditorState.transactionFilter.of((change) =>
    !change.annotation(fromProps) &&
    change.newDoc.length > length &&
    change.newDoc.length > change.startState.doc.length
      ? []
      : change,
  );

function CopyButton({ text }: { text: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);

  // A failure stays until the next try, so there is time to read it.
  useEffect(() => {
    if (result !== "copied") return;
    const timer = setTimeout(() => setResult(null), FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  return (
    <span className="ml-auto flex items-center gap-2">
      {result === "failed" ? (
        <span role="alert" className="text-destructive">
          copy failed
        </span>
      ) : null}
      <Button variant="ghost" size="xs" onClick={copy}>
        {result === "copied" ? "copied ✓" : "copy"}
      </Button>
    </span>
  );
}

/** A box to write Markdown in, with a button that copies all of it. */
export function MarkdownEditor({
  id,
  label,
  value,
  readOnly,
  maxLength,
  onChange,
  errorId,
}: {
  id?: string;
  label: string;
  value: string;
  readOnly: boolean;
  maxLength: number;
  onChange: (value: string) => void;
  /** The element that says why the text is refused. */
  errorId?: string;
}) {
  const parent = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const [accessSlot] = useState(() => new Compartment());

  const report = useEffectEvent((next: string) => onChange(next));
  const create = useEffectEvent(
    (element: HTMLElement) =>
      new EditorView({
        parent: element,
        doc: value,
        extensions: [
          lineNumbers(),
          minimalSetup,
          markdown(),
          highlighting,
          theme,
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            "aria-label": label,
            ...(id ? { id } : {}),
          }),
          accessSlot.of(access(readOnly, errorId)),
          atMost(maxLength),
          EditorView.updateListener.of((update) => {
            const typed = update.transactions.some(
              (change) => change.docChanged && !change.annotation(fromProps),
            );
            if (typed) report(update.state.doc.toString());
          }),
        ],
      }),
  );

  useEffect(() => {
    const created = create(parent.current!);
    view.current = created;
    return () => created.destroy();
  }, []);

  useEffect(() => {
    view.current!.dispatch({
      effects: accessSlot.reconfigure(access(readOnly, errorId)),
    });
  }, [readOnly, errorId, accessSlot]);

  useEffect(() => {
    const { doc } = view.current!.state;
    if (doc.toString() === value) return;
    view.current!.dispatch({
      changes: { from: 0, to: doc.length, insert: value },
      // Undo must not bring back the text this one replaced.
      annotations: [fromProps.of(true), Transaction.addToHistory.of(false)],
    });
  }, [value]);

  return (
    <WindowFrame
      title="markdown"
      action={<CopyButton text={value} />}
      className="bg-code-bg focus-within:ring-ring/50 focus-within:ring-3"
    >
      <div ref={parent} className={readOnly ? "text-muted-foreground" : ""} />
    </WindowFrame>
  );
}
