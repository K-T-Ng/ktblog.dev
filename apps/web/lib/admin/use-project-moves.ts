import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { apiMutation } from "@/lib/api/mutation";
import type { AdminProjectSummary } from "@/lib/api/admin";
import type { components } from "@/lib/api/schema";
import { refreshPublicContent } from "./refresh-public-content";

type Direction =
  components["schemas"]["UpdateProjectPositionRequest"]["direction"];

/**
 * Moves a project by one place, then expires what readers have cached
 * (spec §3.4, §9.5) and reloads the list.
 */
export function useProjectMoves() {
  const router = useRouter();
  // Pending until the reloaded list is shown.
  const [moving, startMoving] = useTransition();
  const [refreshing, startRefreshing] = useTransition();
  const [failure, setFailure] = useState<string | null>(null);
  // Whether readers may not see a move yet.
  const [stale, setStale] = useState(false);

  async function refresh() {
    try {
      await refreshPublicContent("projects");
      setStale(false);
    } catch {
      setStale(true);
    }
  }

  function move({ id, name }: AdminProjectSummary, direction: Direction) {
    setFailure(null);
    startMoving(async () => {
      try {
        const response = await apiMutation(
          `/api/admin/projects/${id}/position`,
          { method: "PUT", body: { direction } },
        );
        if (!response.ok) {
          throw new Error(`PUT position answered ${response.status}`);
        }
      } catch {
        setFailure(
          `Could not move ${name || "Untitled"}. Reload the page and try again.`,
        );
        return;
      }
      await refresh();
      router.refresh();
    });
  }

  return {
    moving,
    move,
    notices: {
      failure,
      errors: {},
      stale: stale ? "Moved" : null,
      refreshing,
      retryRefresh: async () => startRefreshing(refresh),
    },
  };
}
