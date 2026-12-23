const MAX_LENGTH = 2048;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/;

export function safeReturnPath(raw: string | null | undefined): string {
  if (!raw || raw.length > MAX_LENGTH) return "/";
  if (!raw.startsWith("/") || raw[1] === "/" || raw[1] === "\\") return "/";
  if (CONTROL_CHARACTERS.test(raw)) return "/";
  if (raw === "/api" || raw.startsWith("/api/")) return "/";
  if (/^\/login(?:[/?#]|$)/.test(raw)) return "/";
  return raw;
}
