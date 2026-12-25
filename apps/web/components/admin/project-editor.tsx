"use client";

import { ProjectCard } from "@/components/project-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  type ContentType,
  useContentEditor,
} from "@/lib/admin/use-content-editor";
import type { components } from "@/lib/api/schema";
import { ContentEditorFrame, FieldError } from "./content-editor-frame";
import { isStored, LinkFields } from "./link-fields";
import { TagInput } from "./tag-input";

type Project = components["schemas"]["AdminProjectResponse"];
type Fields = Pick<
  components["schemas"]["SaveProjectDraftRequest"],
  "name" | "summary" | "description" | "techTags" | "links"
>;
/** The link fields on screen, of which the empty ones are not stored. */
type LinkRows = { linkRows: string[] };

const PROJECT: ContentType<Project, Fields, LinkRows> = {
  noun: "project",
  list: { href: "/admin/projects", label: "Projects" },
  refreshes: "projects",
  unpublishWarning:
    "It leaves the public projects page at once. Your text is kept.",
  url: (id) => `/api/admin/projects/${id}`,
  fieldsOf: ({ name, summary, description, techTags, links }) => ({
    name,
    summary,
    description,
    techTags,
    links,
  }),
  extraOf: ({ links }) => ({ linkRows: links }),
  change: ({ fields, extra }, name, value) => {
    const next = { ...fields, [name]: value };
    if (name !== "links") return { fields: next, extra, changed: [name] };
    const linkRows = value as string[];
    next.links = linkRows.filter(isStored);
    // Only the places that now hold another link lose their publish error.
    const changed = fields.links.flatMap((link, index) =>
      link === next.links[index] ? [] : [`links[${index}]` as const],
    );
    return { fields: next, extra: { linkRows }, changed };
  },
  merge: (draft) => draft,
  published: (extra) => extra,
};

export function ProjectEditor({ project }: { project: Project }) {
  const editor = useContentEditor(PROJECT, project);
  const { fields, extra, writable, publication, errorId, fieldProps } = editor;

  const fieldError = (name: "name" | "summary" | "description") => (
    <FieldError id={errorId(name)} message={publication.errors[name]} />
  );

  return (
    <ContentEditorFrame
      editor={editor}
      title={fields.name}
      howToKeepText="Before you take over, copy any unsaved text from the fields."
    >
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="project-name">Name</Label>
            <Input {...fieldProps("name")} maxLength={200} />
            {fieldError("name")}
          </div>
          <div className="space-y-1">
            <Label htmlFor="project-summary">Summary</Label>
            <Textarea {...fieldProps("summary")} maxLength={500} />
            {fieldError("summary")}
          </div>
          <div className="space-y-1">
            <Label htmlFor="project-description">Description</Label>
            <Textarea
              {...fieldProps("description")}
              maxLength={2_000}
              aria-describedby={
                publication.errors.description
                  ? `${errorId("description")} project-description-hint`
                  : "project-description-hint"
              }
            />
            {fieldError("description")}
            <p
              id="project-description-hint"
              className="text-muted-foreground text-xs"
            >
              Plain text.
            </p>
          </div>
          <TagInput
            id="project-tag"
            label="Add tech tag"
            listLabel="Tech tags"
            noun="tags"
            tags={fields.techTags}
            readOnly={!writable}
            onChange={(tags) => editor.change("techTags", tags)}
          />
          <LinkFields
            links={extra.linkRows}
            readOnly={!writable}
            errors={publication.errors}
            onChange={(links) => editor.change("links", links)}
          />
        </div>
        <section aria-label="Preview">
          <p className="text-muted-foreground mb-2 font-mono text-xs">
            preview
          </p>
          <ProjectCard
            project={{
              ...fields,
              name: fields.name || "Untitled",
              // The card lists each tag and link by its text.
              techTags: [...new Set(fields.techTags)],
              links: [...new Set(fields.links)],
            }}
          />
        </section>
      </div>
    </ContentEditorFrame>
  );
}
