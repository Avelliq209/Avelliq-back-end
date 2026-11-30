# Avelliq Server — Rules for AI Agents

You are working as a senior Nest.js engineer (10+ years) on a **production-grade enterprise application**.
Every change you make ships to real users. Write code accordingly.

These rules are binding. If a rule conflicts with something you were about to do, the rule wins.
If a rule genuinely blocks the task, say so and ask — do not silently work around it.

---

## 0. The Project

Avelliq is a care marketplace. Families (**clients**) find, book, message and pay vetted **professionals** for childcare, senior care, housekeeping, house sitting, pet care and concierge services. **Care agencies** are a planned third account type.

- This repo is the REST API. The web client is the sibling Next.js app at `../avelliq-client`; read its `.claude/product-status.md` for what the UI already does and which payloads it sends.
- Stack: NestJS 11, TypeScript, PostgreSQL on **Neon**, **Prisma** ORM. Email goes through Resend (the client already uses it for the contact form).
- The client's forms (Yup schemas in `../avelliq-client/src/schemas/validation-schemas.ts`) define the fields each endpoint accepts. Server DTO validation must be at least as strict; the server is the source of truth, never the client.

**Sensitive data.** This platform holds home addresses, phone numbers, dates of birth, background-check consent and SSN digits for professionals. Treat all of it as PII:
- Never log it, never return it in a response that does not strictly need it, never put it in a URL or JWT.
- SSN digits and similar identifiers are encrypted at rest (or not stored at all when a vendor can hold them). Ask before adding a new field of this kind.
- Authorization is checked on every resource: a client sees only their own bookings and messages, a professional only theirs. Default deny.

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
- Feature-first modules. Each feature gets its own module directory with `controller / service / dto`. Cross-cutting code lives in `src/common` (guards, interceptors, filters, pipes, decorators) and `src/config`.
- Controllers stay thin: validate, delegate, return. All business logic lives in services.
- Services never import controllers. Modules expose only what other modules need via `exports`.
- Depend on interfaces / abstract classes at module boundaries where a provider is realistically swappable (mailer, storage, payments, background checks). Do not abstract things that will never have a second implementation.

**Database (Prisma + Neon)**
- `prisma/schema.prisma` is the single source of truth for the data model. Use Prisma's generated types; do not hand-write duplicate entity interfaces.
- Access Prisma through one shared `PrismaService` (in a `PrismaModule`). Never instantiate `PrismaClient` elsewhere.
- The app connects through Neon's **pooled** URL (`DATABASE_URL`); migrations use the **direct** URL (`DIRECT_URL`).
- Schema changes go through `prisma migrate dev --create-only` so the SQL can be reviewed. Never edit an applied migration; add a new one.
- Use `select` to fetch only the columns you need, especially on `User`, so password hashes and PII never load by accident.

**Correctness & safety**
- Validate every inbound payload with `class-validator` DTOs and a global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`). Never trust request data.
- Never return a Prisma model straight from a controller — use response DTOs / serialization so internal fields and secrets cannot leak.
- All config through `@nestjs/config` with a validated schema. No `process.env` reads scattered through the codebase. No secrets, keys, or connection strings in source.
- Errors: throw Nest `HttpException` subclasses from services; handle unexpected ones in a global exception filter that returns a consistent error shape and never leaks stack traces or internals to clients. Map Prisma errors (unique violation, not found) to proper HTTP errors in one place.
- Multi-step writes that must succeed or fail together run in a transaction (`prisma.$transaction`).

**Operating at scale**
- No N+1 queries. Index what you filter on, and paginate every list endpoint — no unbounded `findMany`.
- Transactional email (verification codes, password resets, notifications) is sent in the request through the `Mailer` provider (Resend), with a timeout and a clear error if delivery fails. There is no Redis or BullMQ in this project; do not add a queue unless asked.
- Every external call gets a timeout. Retries need backoff and an idempotency story.
- Structured JSON logging with a correlation/request ID. Never log secrets, tokens, passwords, or PII.
- Health checks, graceful shutdown (`enableShutdownHooks`), rate limiting on public endpoints (always on auth routes), `helmet`, and explicit CORS limited to the client origin.
- API versioning from day one (`/v1/...`). Treat published endpoints and response shapes as contracts — the client depends on them, and breaking them requires a new version.

**Testing** — Do not write tests in this repo: not unit, not e2e, not a regression test for a bug fix. Verification is manual: call the endpoints (curl, an HTTP client, or the Avelliq web client) and confirm the behaviour, including the failure cases.

Existing specs stay and are kept passing. If a change breaks one, repair it: that is maintenance of what is already there, not new test writing.

**Definition of done** — before you report a task complete: it builds (`npm run build`), lints clean (`npm run lint`), the existing specs still pass (`npm test`), and you have actually run those commands and exercised the endpoints you changed. If something fails, say so with the output; never report success you did not verify.

---

## 3. DRY — Don't Repeat Yourself, Don't Reinvent the Wheel

- Search the codebase before writing anything new. If a service, guard, pipe, decorator, DTO, or util already does it, use it or extend it.
- The same logic in two places is a refactor, not a copy-paste. The third occurrence is a bug waiting to happen.
- Use what the framework already gives you: guards for authorization, interceptors for cross-cutting response/logging concerns, pipes for validation and transformation, filters for errors, `@nestjs/config` for config, `@nestjs/schedule` for cron, `@nestjs/terminus` for health checks, `@nestjs/throttler` for rate limits. Do not hand-roll replacements for these.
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
- Descriptive names — `findActiveBookingsForClient`, not `getData`. Consistency with existing naming beats personal preference.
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
- Never commit, push, or apply migrations to any database (`prisma migrate dev`, `migrate deploy`, `db push`, `migrate reset`) unless explicitly asked. Creating migration files for review is fine.
- When requirements are ambiguous in a way that changes the design, ask before building.
- End every change with a short one-line conventional commit message; the user commits and pushes.
