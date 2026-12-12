export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertServerEnv, startTelemetry } =
      await import("./instrumentation.node");
    assertServerEnv();
    startTelemetry();
  }
}
