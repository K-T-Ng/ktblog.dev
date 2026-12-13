import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace-node";
import { SpanKind } from "@opentelemetry/api";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startTelemetry } from "./instrumentation.node";

describe("startTelemetry", () => {
  vi.stubEnv("OTEL_SERVICE_NAME", "ktblog-web");
  const exporter = new InMemorySpanExporter();
  const spanProcessor = new SimpleSpanProcessor(exporter);
  const sdk = startTelemetry(spanProcessor);
  let server: Server;
  let receivedTraceparent: string | undefined;
  let serverUrl: string;

  beforeAll(async () => {
    server = createServer((request, response) => {
      receivedTraceparent = request.headers.traceparent as string | undefined;
      response.end("ok");
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    serverUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await sdk.shutdown();
    server.close();
  });

  it("records a client span named ktblog-web and propagates its trace id", async () => {
    await (await fetch(serverUrl)).text();

    // The span has ended by now, but SimpleSpanProcessor holds it back until the
    // resource's async attributes (e.g. host.id read from /etc/machine-id) have
    // resolved. forceFlush waits for those exports to finish.
    await spanProcessor.forceFlush();

    const [span] = exporter.getFinishedSpans();
    expect(span.kind).toBe(SpanKind.CLIENT);
    expect(span.resource.attributes["service.name"]).toBe("ktblog-web");
    expect(receivedTraceparent).toContain(span.spanContext().traceId);
  });
});
