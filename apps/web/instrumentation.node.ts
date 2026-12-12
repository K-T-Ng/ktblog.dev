import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";
import {
  BatchSpanProcessor,
  type SpanProcessor,
} from "@opentelemetry/sdk-trace-node";
import { ATTR_SERVICE_NAME } from "@opentelemetry/semantic-conventions";
import { readServerEnv } from "./lib/env";

// Next.js keeps serving after a failed instrumentation hook, so exit explicitly
// to make a misconfigured deployment crash at startup instead of on first request.
export function assertServerEnv() {
  try {
    readServerEnv();
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}

// Next.js spans incoming requests but does not propagate context on outgoing
// fetches; the undici instrumentation does, using the SDK's default W3C
// propagator, so the API receives `traceparent`.
export function startTelemetry(
  spanProcessor: SpanProcessor = new BatchSpanProcessor(
    new OTLPTraceExporter({
      url: `${readServerEnv().otlpEndpoint}/v1/traces`,
    }),
  ),
) {
  const sdk = new NodeSDK({
    resource: resourceFromAttributes({ [ATTR_SERVICE_NAME]: "ktblog-web" }),
    instrumentations: [new UndiciInstrumentation()],
    spanProcessors: [spanProcessor],
  });
  sdk.start();
  process.once("SIGTERM", () => void sdk.shutdown());
  return sdk;
}
