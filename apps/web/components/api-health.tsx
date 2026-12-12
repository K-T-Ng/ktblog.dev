import { fetchHealth } from "@/lib/api/health";

export async function ApiHealth() {
  const health = await fetchHealth();

  if (!health) {
    return (
      <p role="status" className="mt-2">
        API unavailable (degraded).
      </p>
    );
  }

  return (
    <dl className="mt-2">
      <dt className="text-muted-foreground">Status</dt>
      <dd>{health.status}</dd>
      <dt className="text-muted-foreground mt-2">Database reachable</dt>
      <dd>{health.databaseReachable ? "Yes" : "No"}</dd>
    </dl>
  );
}
