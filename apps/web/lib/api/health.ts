import type { components } from "./schema";
import { createApiClient } from "./client";

export type HealthResponse = components["schemas"]["HealthResponse"];

export type HealthResult =
  { kind: "ok"; health: HealthResponse } | { kind: "unreachable" };

export async function fetchHealth(): Promise<HealthResult> {
  const client = createApiClient();
  try {
    const { data } = await client.GET("/api/health");
    return data ? { kind: "ok", health: data } : { kind: "unreachable" };
  } catch {
    return { kind: "unreachable" };
  }
}
