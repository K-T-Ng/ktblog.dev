export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

export function readServerEnv() {
  return {
    apiInternalUrl: requireEnv("API_INTERNAL_URL"),
    otlpEndpoint: requireEnv("OTEL_EXPORTER_OTLP_ENDPOINT"),
  };
}
