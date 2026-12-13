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
  const sdk = startTelemetry(new SimpleSpanProcessor(exporter));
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

    // The undici instrumentation ends the client span from a diagnostics-channel
    // event that may fire after the response body has already resolved.
    await vi.waitFor(() => expect(exporter.getFinishedSpans()).toHaveLength(1));

    const [span] = exporter.getFinishedSpans();
    expect(span.kind).toBe(SpanKind.CLIENT);
    expect(span.resource.attributes["service.name"]).toBe("ktblog-web");
    expect(receivedTraceparent).toContain(span.spanContext().traceId);
  });
});
