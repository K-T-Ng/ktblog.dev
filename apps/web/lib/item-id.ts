/** The content item id in a URL segment, or null when it cannot be one. */
export function parseItemId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}
