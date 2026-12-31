import type { components } from "./schema";

export type Problem = components["schemas"]["ProblemResponse"];
export type ProblemCode = NonNullable<Problem["code"]>;

/** Whether the API itself answered with an error, not a proxy in between. */
export function isProblem(response: Response) {
  const type = response.headers.get("content-type") ?? "";
  return !response.ok && type.startsWith("application/problem+json");
}

/** The `code` of an API problem, or undefined for any other response. */
export async function problemCode(response: Response) {
  if (response.ok) return undefined;
  try {
    const problem: Problem = await response.clone().json();
    return problem.code ?? undefined;
  } catch {
    return undefined;
  }
}
