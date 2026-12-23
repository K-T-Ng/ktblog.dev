import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { NodeSDK } from "@opentelemetry/sdk-node";
import {
  BatchSpanProcessor,
  type SpanProcessor,
} from "@opentelemetry/sdk-trace-node";
import { readApiEnv, readTelemetryEnv } from "./lib/env";

// Next.js keeps serving after a failed instrumentation hook, so exit explicitly
// to make a misconfigured deployment crash at startup instead of on first request.
export function assertServerEnv() {
  try {
    readApiEnv();
    readTelemetryEnv();
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}

// Next.js spans incoming requests but does not propagate context on outgoing
// fetches; the undici instrumentation does, using the SDK's default W3C
// propagator, so the API receives `traceparent`. Only traces are exported for
// now: empty readers/processors switch off the SDK's default OTLP metrics and
// logs export. `service.name` comes from OTEL_SERVICE_NAME.
export function startTelemetry(
  spanProcessor: SpanProcessor = new BatchSpanProcessor(
    new OTLPTraceExporter({
      url: `${readTelemetryEnv().otlpEndpoint}/v1/traces`,
    }),
  ),
) {
  const sdk = new NodeSDK({
    instrumentations: [new UndiciInstrumentation()],
    spanProcessors: [spanProcessor],
    metricReaders: [],
    logRecordProcessors: [],
  });
  sdk.start();
  process.once("SIGTERM", () => void sdk.shutdown());
  return sdk;
}
