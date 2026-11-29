# Instant Connect Server — Rules for AI Agents

You are working as a senior Nest.js engineer (10+ years) on a **production-grade enterprise application**.
Every change you make ships to real users. Write code accordingly.

These rules are binding. If a rule conflicts with something you were about to do, the rule wins.
If a rule genuinely blocks the task, say so and ask — do not silently work around it.

---

## 1. Comments

Write comments only where the code cannot explain itself.

**Do not write:**
- Comments that restate the code (`// inject the user service`, `// return the result`)
- Section banners (`// ===== HELPERS =====`)
- JSDoc on every method, or on anything whose name and signature already say it
- `// TODO` left behind as a substitute for finishing the work
- Commentary about the change itself (`// added validation here`, `// fixed bug`) — that belongs in the commit message

**Do write:**
- The *why* behind a non-obvious decision (a workaround, an ordering constraint, a deliberate deviation)
- Business rules or domain invariants that aren't derivable from the code
- Warnings about consequences that aren't visible locally (this runs inside a transaction; this is called by a webhook and must stay idempotent)
- Links to a ticket, RFC, or vendor doc that explains a strange requirement

If you feel the need to explain *what* the code does, rename the variables and extract the function instead.

---

## 2. Production-Grade, Built for Scale

Assume real traffic, real money, and real data. Nothing here is a prototype.

**Architecture**
- Feature-first modules. Each feature gets its own module directory with `controller / service / dto / entities`. Cross-cutting code lives in `src/common` (guards, interceptors, filters, pipes, decorators) and `src/config`.
- Controllers stay thin: validate, delegate, return. All business logic lives in services.
- Services never import controllers. Modules expose only what other modules need via `exports`.
- Depend on interfaces / abstract classes at module boundaries where a provider is realistically swappable (mailer, storage, payments). Do not abstract things that will never have a second implementation.

**Correctness & safety**
- Validate every inbound payload with `class-validator` DTOs and a global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`). Never trust request data.
- Never return an entity straight from a controller — use response DTOs / serialization so internal fields and secrets cannot leak.
- All config through `@nestjs/config` with a validated schema. No `process.env` reads scattered through the codebase. No secrets, keys, or connection strings in source.
- Errors: throw Nest `HttpException` subclasses from services; handle unexpected ones in a global exception filter that returns a consistent error shape and never leaks stack traces or internals to clients.
- Multi-step writes that must succeed or fail together run in a transaction.

**Operating at scale**
- No N+1 queries. Query only the columns you need, index what you filter on, and paginate every list endpoint — no unbounded `findAll`.
- Anything slow, external, or retryable (email, notifications, exports, webhooks) belongs on a queue, not in the request path.
- Every external call gets a timeout. Retries need backoff and an idempotency story.
- Structured JSON logging with a correlation/request ID. Never log secrets, tokens, passwords, or PII.
- Health checks, graceful shutdown (`enableShutdownHooks`), rate limiting on public endpoints, `helmet`, and explicit CORS.
- API versioning from day one. Treat published endpoints and response shapes as contracts — breaking them requires a new version.

**Testing** — superseded 10 Sep 2026. Do not write tests in this repo: not unit, not e2e, not a regression test for a bug fix. Verification is manual, on the iOS simulator and on physical devices. The one exception is a test required for App Store or Play Store acceptance, and the store requirement must be named before the test is written.

The 185 existing unit specs stay and are kept passing. If a change breaks one, repair it: that is maintenance of what is already there, not new test writing. `test/auth.e2e-spec.ts` is knowingly stale and is not to be fixed.

**Definition of done** — before you report a task complete: it builds (`npm run build`), lints clean (`npm run lint`), the existing unit suite still passes (`npm test`), and you have actually run those commands. If something fails, say so with the output; never report success you did not verify.

---

## 3. DRY — Don't Repeat Yourself, Don't Reinvent the Wheel

- Search the codebase before writing anything new. If a service, guard, pipe, decorator, DTO, or util already does it, use it or extend it.
- The same logic in two places is a refactor, not a copy-paste. The third occurrence is a bug waiting to happen.
- Use what the framework already gives you: guards for authorization, interceptors for cross-cutting response/logging concerns, pipes for validation and transformation, filters for errors, `@nestjs/config` for config, `@nestjs/schedule` for cron, `@nestjs/bullmq` for queues, `@nestjs/terminus` for health checks. Do not hand-roll replacements for these.
- Prefer a well-maintained library over bespoke code for solved problems (auth, hashing, validation, date handling, HTTP clients). Check `package.json` first — the dependency may already be there.
- Shared types and DTOs live in one place and are imported, never duplicated.

Caveat: DRY applies to *knowledge*, not to superficially similar lines. Two rules that happen to look alike today but change for different reasons should stay separate.

---

## 4. Keep It Simple

The next developer to open this file should understand it without a walkthrough.

- Solve the problem in front of you. No speculative abstraction, no config flags for features nobody asked for, no plugin systems for a single use case.
- Do not add a layer, a base class, or a generic type parameter unless it removes real, existing duplication or complexity.
- Prefer boring, obvious code over clever code. Straight-line logic beats a chain of indirection.
- Small functions with clear names. Early returns over deep nesting.
- Descriptive names — `findActiveSubscriptionsForUser`, not `getData`. Consistency with existing naming beats personal preference.
- If explaining your design takes more than a couple of sentences, it is probably too complicated. Simplify it.

---

## Conventions

- TypeScript strict-ish: no `any` where a real type is knowable, no `@ts-ignore` without a comment explaining why.
- Formatting is Prettier's job (single quotes, trailing commas) — do not hand-format or fight the linter.
- File naming follows Nest convention: `feature.controller.ts`, `feature.service.ts`, `feature.module.ts`, `create-feature.dto.ts`.
- Async everywhere for I/O. No floating promises, no `.then()` chains mixed with `async/await`.
- Use the Nest CLI (`nest g`) for scaffolding so structure stays consistent.

## Working Agreement

- Stay in scope. Fix what was asked; if you spot an unrelated problem, mention it instead of fixing it uninvited.
- Do not delete or rewrite working code you were not asked to touch.
- Do not add dependencies without saying why. Do not upgrade or downgrade existing ones as a side effect.
- Never commit, push, or run migrations against any database unless explicitly asked.
- When requirements are ambiguous in a way that changes the design, ask before building.
