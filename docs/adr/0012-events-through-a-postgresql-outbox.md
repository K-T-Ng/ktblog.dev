# ADR 0012: Events through a PostgreSQL outbox

- Status: Accepted

## Context

The owner is told about new and edited comments on Discord. A slow or unreachable Discord must not affect the reader who comments, and a restart or a failed call must not lose the notification. The site runs on a single 4 GB VPS (ADR 0008).

## Decision

- **Outbox.** An event (a record that something happened, such as `comment.created`) is inserted into the `outbox_events` table in the same transaction as the change it describes, so both commit or neither does. Comments are the first use, with `comment.created` and `comment.edited`. The payload is only the comment id.
- **Consumer inside the API.** Every 5 seconds it takes up to 10 due events (`FOR UPDATE SKIP LOCKED`), moves `next_attempt_at` one minute ahead and commits. Only then does it call the receiver, so no transaction is open during the call. After a crash, the event is due again a minute later.
- **Result.** A delivered event is deleted. A failed attempt is repeated after 1, 2, 4 … at most 60 minutes, or later if the receiver asks for it (Discord's `Retry-After`). 24 hours after its creation the event gets `failed_at`, stays in the table and is logged as an error.
- **State is read at delivery.** The handler reads the comment then. If it is deleted, its post is hidden or its commenter is banned, nothing is sent and the event counts as done.
- **Discord message.** What happened, the post title and a link to the comment; no names and no comment text. `allowed_mentions` is empty, so a title cannot ping anyone. The call times out after 5 seconds.
- **The webhook URL is a secret, because the URL is the credential.** Spring's HTTP client puts the URL into spans and exception messages. The client is therefore built without Spring's HTTP observation, and failures are logged with the status or exception class only, never with the message or the exception itself. A test asserts that the URL appears in no span and no log line.

Alternatives considered:

- Spring events in memory (`@TransactionalEventListener`, `@Async`): the least code, but a restart or a failed call loses the notification.
- RabbitMQ, Redis Streams or Kafka: another service on the VPS, and an outbox is still needed so that commit and publish cannot diverge.
- Spring Modulith event publication: solves the same problem, but brings a framework for one event handler.

## Consequences

- A committed change always has its event, which survives restarts and outages of the receiver, without a new container.
- **Delivery is at least once.** A crash between the call and the delete sends a message twice, so every handler must tolerate that.
- A notification arrives a few seconds late, and is given up after 24 hours of failures. A failed event stays in the table; nothing sends it again by itself.
- The consumer runs in the API process and polls the database, also when there is nothing to deliver.
- Hard to reverse once more events use it.
