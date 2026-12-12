import createClient from "openapi-fetch";
import { readServerEnv } from "../env";
import type { paths } from "./schema";

export function createApiClient() {
  return createClient<paths>({ baseUrl: readServerEnv().apiInternalUrl });
}
