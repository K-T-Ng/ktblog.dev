"use client";

import { introductionClassName } from "@/components/about-introduction";
import { StackWindow } from "@/components/stack-window";
import {
  type ContentType,
  useContentEditor,
} from "@/lib/admin/use-content-editor";
import type { components } from "@/lib/api/schema";
import { ContentEditorFrame } from "./content-editor-frame";
import { MarkdownField } from "./markdown-field";
import { StackFields } from "./stack-fields";

type About = components["schemas"]["AdminAboutResponse"];
type Fields = Pick<
  components["schemas"]["SaveAboutDraftRequest"],
  "introduction" | "stack"
>;

const ABOUT: ContentType<About, Fields, null> = {
  noun: "about",
  name: "About page",
  refreshes: "about",
  url: () => "/api/admin/about",
  fieldsOf: ({ introduction, stack }) => ({ introduction, stack }),
  extraOf: () => null,
  change: ({ fields, extra }, name, value) => {
    const next = { ...fields, [name]: value };
    // A removed group moves the later ones, so places are compared, not groups.
    const changed = fields.stack.flatMap((group, index) => {
      const now = next.stack[index];
      return [
        ...(group.name === now?.name ? [] : [`stack[${index}].name` as const]),
        ...(group.items === now?.items
          ? []
          : [`stack[${index}].items` as const]),
      ];
    });
    return { fields: next, extra, changed: [name, ...changed] };
  },
  merge: (draft) => draft,
  published: (extra) => extra,
};

export function AboutEditor({ about }: { about: About }) {
  const editor = useContentEditor(ABOUT, about);
  const { fields, writable, publication } = editor;
  const [stackError] = Object.entries(publication.errors)
    .filter(([field]) => field.startsWith("stack"))
    .map(([, message]) => message);

  return (
    <ContentEditorFrame
      editor={editor}
      title="About"
      howToKeepText="Before you take over, keep any unsaved text: the copy button of the editor takes the introduction; copy the Stack from its fields."
    >
      <MarkdownField
        id="about-introduction"
        label="Introduction (Markdown)"
        value={fields.introduction}
        readOnly={!writable}
        error={publication.errors.introduction}
        refusedBelow={stackError}
        maxLength={200_000}
        onChange={(text) => editor.change("introduction", text)}
        fields={
          <StackFields
            stack={fields.stack}
            readOnly={!writable}
            errors={publication.errors}
            onChange={(stack) => editor.change("stack", stack)}
          />
        }
        previewClassName={introductionClassName}
        previewExtra={
          <section aria-label="Stack preview">
            <StackWindow stack={fields.stack} />
          </section>
        }
      />
    </ContentEditorFrame>
  );
}
