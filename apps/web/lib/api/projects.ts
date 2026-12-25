import { cacheLife, cacheTag } from "next/cache";
import { createApiClient } from "./client";
import type { components } from "./schema";
import { REVALIDATE_SECONDS } from "./revalidate";

export type Project = components["schemas"]["ProjectResponse"];
const MAX_PROJECTS = 50;

export async function fetchProjects(): Promise<Project[]> {
  "use cache";
  cacheLife({ revalidate: REVALIDATE_SECONDS });
  cacheTag("projects");

  const { data } = await createApiClient().GET("/api/projects", {
    params: { query: { size: MAX_PROJECTS } },
  });
  if (!data) {
    throw new Error("Failed to load projects");
  }
  return data.items;
}
