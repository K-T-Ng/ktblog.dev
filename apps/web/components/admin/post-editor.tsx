"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { slugFromTitle } from "@/lib/admin/slug";
import {
  type ContentType,
  useContentEditor,
} from "@/lib/admin/use-content-editor";
import type { components } from "@/lib/api/schema";
import { ContentEditorFrame, FieldError } from "./content-editor-frame";
import { MarkdownField } from "./markdown-field";

type Post = components["schemas"]["AdminPostResponse"];
type Fields = Pick<
  components["schemas"]["SavePostDraftRequest"],
  "title" | "slug" | "summary" | "body"
>;
type Slug = { slugFixed: boolean; slugFollows: boolean };

const POST: ContentType<Post, Fields, Slug> = {
  noun: "post",
  list: { href: "/admin/posts", label: "Posts" },
  refreshes: "posts",
  unpublishWarning:
    "Readers get a 404 page at once. The slug and your text are kept.",
  deleteWarning:
    "It is removed for good, with its comments and likes. You cannot undo this.",
  url: (id) => `/api/admin/posts/${id}`,
  fieldsOf: ({ title, slug, summary, body }) => ({
    title,
    slug,
    summary,
    body,
  }),
  extraOf: ({ title, slug, slugFixed }) => ({
    slugFixed,
    // A slug that differs from what the title suggests was typed by hand.
    slugFollows: slug === slugFromTitle(title),
  }),
  change: ({ fields, extra }, name, value) => {
    const next = { ...fields, [name]: value };
    const slugFollows = extra.slugFollows && name !== "slug";
    // A change of the title can change the slug along with it.
    const movesSlug = name === "title" && slugFollows && !extra.slugFixed;
    if (movesSlug) next.slug = slugFromTitle(value);
    return {
      fields: next,
      extra: { ...extra, slugFollows },
      changed: movesSlug ? [name, "slug"] : [name],
    };
  },
  // A publish elsewhere fixes the slug without raising the revision.
  merge: ({ fields, extra }, { slug, slugFixed }) => ({
    fields: slugFixed ? { ...fields, slug } : fields,
    extra: { ...extra, slugFixed },
  }),
  published: (extra) => ({ ...extra, slugFixed: true }),
};

export function PostEditor({ post }: { post: Post }) {
  const editor = useContentEditor(POST, post);
  const { fields, extra, writable, publication, errorId, fieldProps } = editor;

  const fieldError = (name: keyof Fields) => (
    <FieldError id={errorId(name)} message={publication.errors[name]} />
  );
  const slugHint = extra.slugFixed
    ? "Fixed since the first publish."
    : extra.slugFollows
      ? "Follows the title until you change it."
      : null;

  return (
    <ContentEditorFrame
      editor={editor}
      title={fields.title}
      howToKeepText="Before you take over, keep any unsaved text: the copy button of the editor takes all the Markdown."
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="post-title">Title</Label>
          <Input {...fieldProps("title")} maxLength={200} />
          {fieldError("title")}
        </div>
        <div className="space-y-1">
          <Label htmlFor="post-slug">Slug</Label>
          <Input
            {...fieldProps("slug")}
            readOnly={!writable || extra.slugFixed}
            maxLength={200}
            aria-describedby={
              publication.errors.slug
                ? errorId("slug")
                : slugHint
                  ? "post-slug-hint"
                  : undefined
            }
          />
          {fieldError("slug")}
          {slugHint ? (
            <p id="post-slug-hint" className="text-muted-foreground text-xs">
              {slugHint}
            </p>
          ) : null}
        </div>
        <div className="space-y-1 md:col-span-2">
          <Label htmlFor="post-summary">Summary</Label>
          <Textarea {...fieldProps("summary")} maxLength={500} />
          {fieldError("summary")}
        </div>
      </div>
      <MarkdownField
        id="post-body"
        label="Body (Markdown)"
        value={fields.body}
        readOnly={!writable}
        error={publication.errors.body}
        maxLength={200_000}
        onChange={(body) => editor.change("body", body)}
      />
    </ContentEditorFrame>
  );
}
