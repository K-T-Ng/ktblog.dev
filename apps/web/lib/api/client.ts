import createClient from "openapi-fetch";
import { readApiEnv } from "../env";
import type { paths } from "./schema";

export function createApiClient() {
  return createClient<paths>({ baseUrl: readApiEnv().apiInternalUrl });
}
