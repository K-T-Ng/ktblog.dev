import { afterEach, describe, expect, it, vi } from "vitest";
import { readApiEnv, readTelemetryEnv, requireEnv } from "./env";

describe("env", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the value of a set variable", () => {
    vi.stubEnv("SOME_VARIABLE", "value");

    expect(requireEnv("SOME_VARIABLE")).toBe("value");
  });

  it("fails fast naming the missing variable", () => {
    vi.stubEnv("API_INTERNAL_URL", "");

    expect(() => readApiEnv()).toThrow("API_INTERNAL_URL");
  });

  it("fails fast when the OTLP endpoint is missing", () => {
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "");

    expect(() => readTelemetryEnv()).toThrow("OTEL_EXPORTER_OTLP_ENDPOINT");
  });

  it("reads the API variable without needing the telemetry one", () => {
    vi.stubEnv("API_INTERNAL_URL", "http://api:8080");
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "");

    expect(readApiEnv()).toEqual({ apiInternalUrl: "http://api:8080" });
  });
});
