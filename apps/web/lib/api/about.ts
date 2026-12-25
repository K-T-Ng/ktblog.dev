import { cacheLife, cacheTag } from "next/cache";
import { createApiClient } from "./client";
import type { components } from "./schema";

const ABOUT_REVALIDATE_SECONDS = 300;

export async function fetchAbout(): Promise<
  components["schemas"]["AboutResponse"]
> {
  "use cache";
  cacheLife({ revalidate: ABOUT_REVALIDATE_SECONDS });
  cacheTag("about");

  const { data } = await createApiClient().GET("/api/about");
  if (!data) {
    throw new Error("Failed to load the About page");
  }
  return data;
}
