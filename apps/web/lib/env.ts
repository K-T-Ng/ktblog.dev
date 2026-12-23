export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

export function readApiEnv() {
  return { apiInternalUrl: requireEnv("API_INTERNAL_URL") };
}

export function readTelemetryEnv() {
  return { otlpEndpoint: requireEnv("OTEL_EXPORTER_OTLP_ENDPOINT") };
}
