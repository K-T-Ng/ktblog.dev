# Coding Standards

Judgement rules only. Anything a tool can enforce (ktlint/detekt, ESLint/Prettier) belongs in CI tooling, not here. Reviewers enforce this document.

## General

- Clean code: intention-revealing names, small focused functions and components, no dead or commented-out code, no speculative abstraction (YAGNI).
- New dependencies need a justification in the PR body.
- Configuration has no default for credentials or connection URLs; a missing value must fail startup (backend: startup fails; web: `instrumentation.ts` exits the server). Every required environment variable is listed in `AGENTS.md` under Environment variables; add new ones there in the same PR.

## Backend

- Global layering: `controller/` → `service/` → `repository/`. Controllers hold no business logic.
- Constructor injection only.
- Prefer immutability (`val`, data classes). No `!!`.
- JPA entities declare their generated `id` in the class body (`val id: Long? = null`), not as a constructor parameter.
- DTOs and JPA entities are separate. Entities never leave the service layer through a controller.
- API request/response DTOs live together in the `dto/` package, not next to the controller that uses them.
- Application exceptions live together in the `exception/` package, not next to the service that throws them.
- Shared domain types (enums such as `Provider` and `SignInFailure`, and the session principal `SignedInUser`) live in `domain/`, not in `service/`; a JPA `AttributeConverter` in `entity/` maps enums to their stored column values.
- Services take no servlet or Spring Security types (`HttpSession`, `HttpServletRequest`, `Authentication`); controllers and security handlers translate them first.
- Transactions live at the service layer; read-only operations use `@Transactional(readOnly = true)`.
- Validate input at the API boundary with Bean Validation.
- Every controller method sets an explicit `operationId` with `@Operation(operationId = "listPosts")`; the generated frontend client takes its names from them. `OpenApiContractLintTest` enforces it, along with the allowed verbs (`VERBS` in that file), uniqueness, no trailing digit and one path and method per handler.
- Services throw domain exceptions that extend `ApiException` (in `exception/`, no web-layer types beyond `HttpStatus`).
- Only the `@RestControllerAdvice` and, for 401/403 raised inside the security filter chain, `ProblemDetailsSecurityHandlers` turn exceptions into RFC 9457 Problem Details, including a catch-all that hides internal messages; controllers and services never build error responses.
- Problem Details for a domain error carry a `code` property, a stable `snake_case` name (`edit_lock_lost`). For domain errors, clients decide by `code`, never by comparing message texts.
- Classes stored in the session (such as `SignedInUser`) outlive a deploy: a PR that renames, moves or changes the fields of one also handles the sessions already stored, and says how in the PR body.
- No N+1 queries (fetch join or entity graph). List endpoints are paginated.
- Merged Liquibase changesets are immutable; changes go in new changesets.
- A database `CHECK` list that mirrors a Kotlin enum is updated by a new changeset in the same PR that adds an enum value.
- Structured logs carry the trace id. Never log personal data or tokens. The internal user id (`users.id`) may appear in logs and traces; names, email addresses, avatar URLs, provider user ids and session ids may not. Comment texts, and URLs that contain a credential (such as a webhook URL), never appear in logs or traces, also not inside an exception message.

## Testing

- Security and CSRF tests use the real token flow (`GET /api/auth/csrf`, then send the token in `X-XSRF-TOKEN` with the cookie); never `.with(csrf())`, which replaces the token repository and hides CSRF bugs.
- A component with behaviour (click handler, effect, observer, runtime warning) has a test that runs it in a DOM environment and fails on `console.error`/`console.warn`; `renderToStaticMarkup` only covers markup.

## Frontend

- Server Components by default; `'use client'` only where interaction is needed, as low in the tree as possible.
- Fetch data on the server. The browser calls same-origin `/api/*` only for user actions (likes, comments, admin edits). Outside `/api/*`, the browser calls only the web app: the admin's article preview (`POST /admin/preview`, a route handler) and the cache-expiry route handler (ADR 0009).
- TypeScript strict, no `any`.
- TypeScript 7 and 6 are installed side by side: `tsc` comes from `@typescript/native` (7), while the `typescript` package aliases `@typescript/typescript6` for tools that import the compiler API. Remove both aliases once `typescript-eslint`, `eslint-config-next` and `openapi-typescript` support TypeScript 7 in stable releases.
- Server code calls the API through `createApiClient()` (`lib/api/client.ts`); no hand-written `fetch` to `API_INTERNAL_URL` and no `as` casts of response bodies.
- `lib/` does not import from `components/`; share class names through CSS or a constant.
- Semantic, accessible HTML; every route sets `metadata` or `generateMetadata`, or carries a comment saying it inherits the root layout's.
- Styling with Tailwind and shadcn/ui only.
- Do not read the clock or randomness (`Date.now()`, `new Date()` without an argument, `Math.random()`, `crypto.randomUUID()`) in a Server Component or in a library it calls (such as Shiki) outside a `'use cache'` function or a dynamic component inside `<Suspense>`.
- Base UI components that render a non-button element (`render={<Link />}`, `render={<a />}`) set `nativeButton={false}`; for plain navigation put `buttonVariants()` on `<Link>` or `<a>` instead of using `Button`.
- A client component that performs a user action shows its failure to the reader (inline text with `role="alert"`); `console.error` alone is not feedback.

## Security

- Every state-changing request carries a CSRF token; the one exception is the cache-expiry route handler, protected as ADR 0009 describes. The session cookie is `httpOnly; Secure; SameSite=Lax`.
- No secrets in the repo.

## Observability

- Meaningful business operations (e.g. publish article, post comment) get an Observation/span and metrics with consistent names.
- A transaction is observed from outside, by an annotation on its `service/` method next to `@Transactional`: `@ObservedRead("<name>")` for a read-only one, `@ObservedWrite("<name>")` for a write. The observation then starts before `BEGIN` (so an unreachable database is recorded) and ends after `COMMIT` or `ROLLBACK`. Only an unexpected failure marks it as an error; an expected 4xx does not. Do not also observe the operation inside the transaction, and call the method from another bean, because a call within the same class bypasses both annotations. `SignInService` is the one exception.
- Wrap an operation without a transaction in a service method with `observationRegistry.observeOperation("<name>") { ... }` (`service/Observations.kt`); do not call `Observation.createNotStarted` directly or write a per-service helper.
- Instrumentation is asserted in tests (`TestObservationRegistry` or an in-memory exporter).
- Propagate W3C trace context end to end; do not add custom propagation formats.
- Observation names are lowercase, dot-separated and low-cardinality (`post.publish`, `comment.create`); put variable data in key values, not in the name. Metric and span names derive from the observation name.
- Resource attributes (`service.name`, `deployment.environment.name`) come from `OTEL_SERVICE_NAME` / `OTEL_RESOURCE_ATTRIBUTES`; code never hard-codes them. Exception: the backup hooks (`infra/backup/hooks/`) write the collector URL and `service.name` themselves, because the backup image runs hooks with a reduced environment.
- Telemetry is exported over OTLP to the endpoint in `OTEL_EXPORTER_OTLP_ENDPOINT`; there is no default.
