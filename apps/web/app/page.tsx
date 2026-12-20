import { Suspense } from "react";
import { ApiHealth } from "@/components/api-health";

export default function HomePage() {
  return (
    <section className="max-w-3xl">
      <h1 className="font-heading text-3xl font-extrabold tracking-tight">
        ktblog.dev
      </h1>
      <p className="text-muted-foreground mt-4">
        Posts and projects coming soon.
      </p>
      <h2 className="font-heading mt-8 text-xl font-bold">API health</h2>
      <Suspense fallback={<p className="mt-2">Checking API…</p>}>
        <ApiHealth />
      </Suspense>
    </section>
  );
}
