const COPIED_MS = 1200;

export type CopyResult = "copied" | "failed" | null;

export const COPY_LABEL = "copy";
export const COPY_FAILED_LABEL = "copy failed";

export function copyLabel(result: CopyResult): string {
  return result === "copied" ? "copied ✓" : COPY_LABEL;
}

/**
 * The behaviour of one copy button. `show` gets the result of each try:
 * "copied" turns to null after a moment, while a failure stays until the next
 * try, so there is time to read it.
 */
export function createCopier(show: (result: CopyResult) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => clearTimeout(timer);

  async function copy(text: string) {
    let result: CopyResult = "copied";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      result = "failed";
    }
    cancel();
    show(result);
    if (result === "copied") timer = setTimeout(() => show(null), COPIED_MS);
  }

  return { copy, cancel };
}
