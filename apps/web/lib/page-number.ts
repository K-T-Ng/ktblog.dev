// Mirrors the `maximum` of the `page` query parameter in api/openapi.yaml,
// which openapi-typescript does not emit. Larger values are rejected by the API.
export const MAX_PAGE_NUMBER = 100_000;

export function parsePageNumber(raw: string | string[] | undefined): number {
  const page = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(page) && page > 0 ? page : 0;
}

export function isPageNumberAllowed(page: number): boolean {
  return page <= MAX_PAGE_NUMBER;
}
