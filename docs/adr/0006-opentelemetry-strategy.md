# ADR 0006: OpenTelemetry strategy

- Status: Accepted

## Context

We want traces, metrics and logs from day one, correlated across services, without vendor lock-in.

## Decision

Emit traces, metrics and logs from Next.js and Spring through an OTel Collector, with W3C trace context end to end (browser request → Caddy → Next.js → Spring → SQL). `web` exports traces only for now. No browser RUM for now. Spring uses Spring Boot 4's native OpenTelemetry support (Micrometer Observation + OTLP), plus hand-written Observations/spans and metrics for business operations; not the Java agent. Exporters differ per environment: local dev sends to a `grafana/otel-lgtm` container, production to Grafana Cloud Free through the collector's OTLP exporter (switched by env), tests to an in-memory exporter / `TestObservationRegistry` with assertions and no backend.

## Consequences

- Local dev and production use the same collector pipeline; only the exporter changes. Tests use an in-memory exporter instead.
- Instrumentation is testable and asserted.
- Browser-side performance is not observed yet.
