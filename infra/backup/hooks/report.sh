#!/bin/sh
# Sends one OTLP log record to the collector: report.sh <severity-number> <severity> <body> <attribute-json>.
# Hooks get a reduced environment, so the collector address and service name are written here.
set -eu

curl -fsS --retry 3 --retry-all-errors --max-time 10 -H 'Content-Type: application/json' --data-binary @- \
  http://otel-collector:4318/v1/logs >/dev/null <<JSON
{"resourceLogs": [{
  "resource": {"attributes": [{"key": "service.name", "value": {"stringValue": "ktblog-backup"}}]},
  "scopeLogs": [{"logRecords": [{
    "timeUnixNano": "$(date +%s%N)",
    "severityNumber": $1,
    "severityText": "$2",
    "body": {"stringValue": "$3"},
    "attributes": [$4]
  }]}]
}]}
JSON
