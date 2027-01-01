/** Whether a URL, resolved against `base` when it is relative, uses one of the protocols. */
export function hasProtocol(
  url: string,
  protocols: ReadonlySet<string>,
  base?: string,
): boolean {
  // URL reads a scheme as browsers do, whatever its case.
  return URL.canParse(url, base) && protocols.has(new URL(url, base).protocol);
}
