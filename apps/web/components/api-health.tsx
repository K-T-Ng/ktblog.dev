import { connection } from "next/server";
import { fetchHealth } from "@/lib/api/health";

export async function ApiHealth() {
  await connection();
  const result = await fetchHealth();

  if (result.kind === "unreachable") {
    return (
      <p role="status" className="mt-2">
        API unreachable.
      </p>
    );
  }

  const { health } = result;

  return (
    <dl className="mt-2">
      <dt className="text-muted-foreground">Status</dt>
      <dd>{health.status}</dd>
      <dt className="text-muted-foreground mt-2">Database reachable</dt>
      <dd>{health.databaseReachable ? "Yes" : "No"}</dd>
    </dl>
  );
}
