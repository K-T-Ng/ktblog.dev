import { useCallback, useEffect } from "react";

/**
 * Makes the browser warn before the tab closes with unsaved text. A page left
 * within the app is only hidden: its effects stop while its text stays, so the
 * warning stays too and asks `hasUnsaved` again when the tab is closed.
 */
export function useLeaveWarning(
  unsaved: boolean,
  /** Reads current state, also of a hidden page; keeps its identity. */
  hasUnsaved: () => boolean,
) {
  const warn = useCallback(
    (event: BeforeUnloadEvent) => {
      if (hasUnsaved()) event.preventDefault();
    },
    [hasUnsaved],
  );

  useEffect(() => {
    if (!unsaved) return;
    window.addEventListener("beforeunload", warn);
    return () => {
      if (!hasUnsaved()) window.removeEventListener("beforeunload", warn);
    };
  }, [unsaved, warn, hasUnsaved]);
}
