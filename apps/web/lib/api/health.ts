import type { components } from "./schema";

export type HealthResponse = components["schemas"]["HealthResponse"];

const DEFAULT_API_INTERNAL_URL = "http://api:8080";

export async function fetchHealth(): Promise<HealthResponse | null> {
  const baseUrl = process.env.API_INTERNAL_URL ?? DEFAULT_API_INTERNAL_URL;
  try {
    const response = await fetch(`${baseUrl}/api/health`, {
      cache: "no-store",
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as HealthResponse;
  } catch {
    return null;
  }
}
