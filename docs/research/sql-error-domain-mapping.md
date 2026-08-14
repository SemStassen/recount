# Mapping SQL Failures to Domain Errors

## Executive summary

Mature systems generally use two translations, not one:

1. The driver or ORM classifies database facts (`23505`, `P2002`, `UniqueConstraintViolationException`, retryable serialization failure).
2. The persistence adapter interprets the violated constraint in the context of the attempted write and returns an application/domain outcome.

SQLSTATE is the most stable PostgreSQL discriminator; PostgreSQL explicitly recommends testing codes rather than localized messages and provides object names in separate fields for class 23 errors. An ORM category is preferable when it preserves the same facts portably. Neither a bare `23505` nor a generic ORM “unique violation” identifies the invariant: the constraint name (or, less reliably, ORM field metadata) does.

For Recount, keep driver/Effect/Drizzle unwrapping in one runtime-server helper, but keep constraint-to-meaning switches beside the concrete repository operation. Give every business-significant unique, FK, exclusion, and check constraint an explicit stable name in `@recount/db`; export that name from the schema module when both DDL and an adapter need it, rather than repeating string literals. Repository adapters should convert expected races to the narrow errors already declared by the shared repository port. Unknown constraints, malformed result rows, connection failures, and programming/schema drift remain `RepositoryError.Unexpected`. Client prediction may produce the same domain error from local facts, but must reconcile to the authoritative server outcome.

## Evidence

| Project / layer | Discriminator | Translation location | Result and lesson |
| --- | --- | --- | --- |
| PostgreSQL | Five-character SQLSTATE plus separate `constraint`, table, and column diagnostic fields | Driver-facing code | PostgreSQL says applications should test codes, not message text. `23505`, `23503`, `23514`, `40001`, and `40P01` distinguish unique, FK, check, serialization, and deadlock failures. Object fields avoid parsing localized prose. [Official error-code appendix](https://www.postgresql.org/docs/18/errcodes-appendix.html) |
| Prisma | `PrismaClientKnownRequestError`, Prisma code, and `meta`; notably `P2002` unique, `P2003` FK, `P2025` missing dependency, and `P2034` write conflict/deadlock | Prisma query engine first; application catches known request errors | Prisma provides a portable ORM vocabulary and documents `meta.target` as field information. Applications still need operation context to decide whether `P2002` means email taken, duplicate idempotency key, or another invariant. [Official error reference](https://www.prisma.io/docs/orm/reference/error-reference#prisma-client-query-engine), [official handling example using `instanceof` and `code`](https://www.prisma.io/docs/orm/prisma-client/debugging-and-troubleshooting/handling-exceptions-and-errors) |
| Drizzle | No cross-driver domain exception taxonomy; constraints can be explicitly named in schema declarations | Driver/adapter remains responsible | Drizzle exposes names for `unique`, `uniqueIndex`, `foreignKey`, `primaryKey`, and `check`; generated names also exist, but explicit names form a safer application contract. Its role here is DDL/query construction, not domain translation. [Official constraints documentation](https://orm.drizzle.team/docs/indexes-constraints) |
| Effect SQL v4 | `SqlError` with tagged reasons such as `UniqueViolation`, `ConstraintError`, `SerializationError`, and `DeadlockError`; retryability is explicit | SQL client integration | The PostgreSQL integration classifies SQLSTATE centrally and carries the unique constraint name. Other class-23 failures currently become the broader `ConstraintError`, retaining the driver cause. This is a good infrastructure normalization layer, not a domain model. [`SqlError.ts`](https://github.com/Effect-TS/effect/blob/6d2a942ed7cd33b8fd79d549edba33bc9e2a7e3e/packages/effect/src/unstable/sql/SqlError.ts), [`PgClient.ts` classifier](https://github.com/Effect-TS/effect/blob/6d2a942ed7cd33b8fd79d549edba33bc9e2a7e3e/packages/sql/pg/src/PgClient.ts) |
| Medusa | MikroORM exception classes with raw SQLSTATE fallback (`23505`, `23502`, `23503`, `42703`) | Shared DAL database-error mapper | Medusa converts all unique violations to `INVALID_DATA`, FK violations to `NOT_FOUND`, and parses PostgreSQL `detail` for friendly values. It is pragmatic but coarse: it does not use named constraints to recover capability-specific meaning, and parsing detail is weaker than structured diagnostics. [`db-error-mapper.ts`](https://github.com/medusajs/medusa/blob/dde167d0be4c23ed37aa7a3d71721728e31f3e96/packages/core/utils/src/dal/mikro-orm/db-error-mapper.ts) |
| Vendure | Driver code/errno through TypeORM wrappers; message regex fallback | Service helper | Vendure recognizes FK violations across PostgreSQL, MySQL/MariaDB, and SQLite, then falls back to `/foreign key/i`. This is useful compatibility classification, but deliberately cannot identify which relationship failed. [`db-errors.ts`](https://github.com/vendure-ecommerce/vendure/blob/4a59d15d15aea97a245fc66549869dc64f3a890b/packages/core/src/service/helpers/utils/db-errors.ts) |
| PostgREST (Supabase's API layer) | SQLSTATE and SQLSTATE classes | HTTP error adapter | PostgREST maps database categories to protocol status codes centrally (for example integrity violations to conflict/bad request classes), while preserving PostgreSQL error details. This is exemplary protocol translation, but it produces HTTP outcomes rather than domain-specific errors. [`Error.hs`](https://github.com/PostgREST/postgrest/blob/59081195f0415ac33f8746356ea1c97d7e854d0e/src/PostgREST/Error.hs), [official error documentation](https://docs.postgrest.org/en/stable/references/errors.html) |
| Rails / Active Record (non-TS reference) | Adapter maps vendor errors to subclasses such as `RecordNotUnique`, `InvalidForeignKey`, `SerializationFailure`, and `Deadlocked` | Database adapter, below repositories/models | Rails demonstrates a durable layered exception hierarchy: database adapters normalize vendor facts, while model/application code determines business meaning. The generic exceptions intentionally do not claim that every duplicate is the same domain failure. [`errors.rb`](https://github.com/rails/rails/blob/5c98459181f3c8e22049db934ca52b811202ec3b/activerecord/lib/active_record/errors.rb), [`postgresql_adapter.rb`](https://github.com/rails/rails/blob/5c98459181f3c8e22049db934ca52b811202ec3b/activerecord/lib/active_record/connection_adapters/postgresql_adapter.rb) |

Vercel AI SDK was not included as evidence: its core is an AI transport/tooling library and does not provide a mature relational persistence boundary relevant to this question. Supabase's instructive database-error behavior lives primarily in PostgreSQL/PostgREST rather than a TypeScript ORM abstraction.

## What the evidence says

### Raw SQLSTATE versus ORM classes

- Prefer a structured ORM/Effect reason when it is stable, typed, and preserves the underlying constraint. Effect SQL's `UniqueViolation` and Prisma's known request errors meet much of this requirement.
- Drop to SQLSTATE at the driver boundary when the wrapper is incomplete. This is not an abstraction failure: SQLSTATE is PostgreSQL's supported machine interface. Do not inspect `message` unless supporting a driver that exposes no structured field.
- Preserve the original cause for observability and for future refinement. Do not expose database prose or constraint names over the public protocol by default.

### Named constraints

- A violation category says what database rule failed; a constraint name says which invariant won a race.
- Explicit names are most valuable for partial unique indexes, composite ownership FKs, exclusion constraints, and checks. Column lists are insufficient for partial/expression indexes and can change shape across ORMs/providers.
- Treat names used by code as a schema-to-adapter contract. Renaming one requires a migration and adapter update. Generated names are acceptable only when code never branches on them.
- Do not create one global catalogue of every constraint. Export only business-significant names from the schema module that declares them. This keeps DDL and adapter comparison on one symbol without turning physical schema vocabulary into shared domain API.

### Where translation belongs

- **Database client layer:** normalize driver errors and retryability (`SqlError`, SQLSTATE categories). It lacks operation meaning.
- **Concrete repository adapter:** map a known constraint for a known write to the repository port's typed outcome. This is the narrowest layer that knows both persistence details and caller intent.
- **Domain workflow:** define the semantic error contract and perform pre-checks needed for good UX, but do not decode SQLSTATE or know constraint names. The database remains the final arbiter under concurrency.
- **Application/protocol flow:** authorize, own transactions/retries, and encode typed outcomes. It should not rediscover database constraints.

Pre-checks and constraint mapping are complementary. A `SELECT` can make the ordinary path understandable, but only the constraint closes the check-then-insert race. A unique violation should become a typed expected outcome only when the adapter recognizes the exact invariant; “any `23505` means AlreadyExists” hides schema drift and unrelated bugs.

## Recommendations for Recount

1. Keep the existing two-stage shape: `runtime-server/sql-errors.ts` unwraps `EffectDrizzleQueryError`/`SqlError`; each repository maps recognized constraints to its port errors.
2. Strengthen infrastructure classification for non-unique class-23 errors. Effect currently exposes FK failures as `ConstraintError`; inspect the preserved PostgreSQL cause's `code === "23503"` as well as `constraint`, so a check or exclusion constraint with the same name cannot be mistaken for an FK.
3. Move business-significant constraint strings to their `packages/db/src/schema/*` module and reuse the exported constant in both Drizzle declarations and runtime-server adapters. Recount currently duplicates `time_record_project_workspace_fk` and `time_record_one_running_timer_per_member` between schema and adapter; `time_record_pkey` is also an implicit generated-name dependency.
4. Explicitly name primary/unique constraints when adapter behavior depends on them. Prefer purpose names such as `time_record_one_running_timer_per_member` over names derived only from columns.
5. Return capability-specific errors where the shared operation already has one (`ProjectAlreadyExistsError`, `ProjectNotFoundError`). Use generic `RepositoryError.AlreadyExists`, `InvalidReference`, or `Conflict` only when that is intentionally the repository port's public semantic vocabulary.
6. Keep unknown constraint names and all decoding/infrastructure failures as `RepositoryError.Unexpected`, retaining the cause. Log structured SQL tag/code/constraint internally; redact values and raw detail at protocol boundaries.
7. Retry `SerializationError`/deadlock at the server transaction owner, with a bounded policy, only when the whole transaction is safe to replay. Do not present those as deterministic domain rejection or retry them in the repository halfway through a workflow.
8. Test with real PostgreSQL: one integration case per mapped constraint, including two concurrent attempts for race-sensitive uniqueness. Repository contract tests should assert the typed outcome; adapter tests should also prove an unrecognized constraint remains unexpected.
9. Keep the optimistic client database-agnostic. It may predict `Conflict`/`AlreadyExists` from its local overlay, but the same stable command must accept correction from the server when authoritative facts or a concurrent write differ.

## Bottom line

Use SQLSTATE/ORM classes to classify infrastructure facts, named constraints to identify the invariant, and the concrete repository operation to assign domain meaning. Centralize mechanics, not semantics: one server helper should understand Effect/Drizzle/PostgreSQL error envelopes, while each capability adapter owns the small mapping from its schema constraints to its declared repository outcomes.
