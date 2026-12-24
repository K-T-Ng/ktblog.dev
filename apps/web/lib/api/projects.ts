import { cacheLife, cacheTag } from "next/cache";
import { createApiClient } from "./client";
import type { components } from "./schema";

export type Project = components["schemas"]["ProjectResponse"];

const PROJECT_REVALIDATE_SECONDS = 300;
const MAX_PROJECTS = 50;

export async function fetchProjects(): Promise<Project[]> {
  "use cache";
  cacheLife({ revalidate: PROJECT_REVALIDATE_SECONDS });
  cacheTag("projects");

  const { data } = await createApiClient().GET("/api/projects", {
    params: { query: { size: MAX_PROJECTS } },
  });
  if (!data) {
    throw new Error("Failed to load projects");
  }
  return data.items;
}
