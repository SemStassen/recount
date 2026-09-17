# Error mapping across layers in public Effect projects

Investigated 2026-09-16. Source review only; no application changes. Examples demonstrate implementation choices, not a survey of ecosystem prevalence or evidence of production scale. Commit-pinned source can differ from a deployed release.

## Hazel Chat: database errors preserved internally and translated at RPC

Snapshot: `f033d6058021f0cac6a4e461c902122eab32ed91`.

The database adapter maps recognized PostgreSQL failures into `DatabaseError`, classifies constraint/connection/query failures, and retains the original `cause`. Its `execute` method uses that mapper in `Effect.tryPromise`; unrecognized exceptions are thrown rather than classified as database failures. [Database adapter](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/db/src/services/database.ts#L43-L69), [execute](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/db/src/services/database.ts#L123-L134).

Repository interfaces expose that same `DatabaseError` (and, for some operations, `SchemaError`) rather than wrapping it in a separate repository error for every call. [Repository interface](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/db/src/services/repository.ts#L34-L62).

The shared `withRemapDbErrors` helper translates `DatabaseError` and `SchemaError` into `InternalServerError`, adding operation/entity context. It uses tag predicates with `Effect.catchIf` and returns `Effect.fail(new InternalServerError(...))`; unrelated error variants remain in its declared error union. It includes type assertions, so this is evidence of a shared mapping policy, not an endorsement of its generic implementation. [Helper](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/domain/src/errors.ts#L132-L159).

Channel RPC handlers use that helper for create/update/delete. The same file also contains an inline `Effect.catchTag("DatabaseError", ...)` returning `Effect.fail(new InternalServerError(...))`. This directly establishes that an application uses both shared and inline remapping. [Shared helper call](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/backend/src/rpc/handlers/channels.ts#L100-L115), [inline remapping](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/backend/src/rpc/handlers/channels.ts#L438-L450).

The observed flow is PostgreSQL failure → DatabaseError → repository propagation → RPC InternalServerError. The helper converts the cause to a string, and InternalServerError has a schema field for cause; do not assume this is a sanitization policy suitable for Recount. [Error schema](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/domain/src/errors.ts#L59-L66).

## Demonstration project: tim-smart/effect-http-play

Inspected revision: `bb9e656329294f4f05827d20571ef110e9a421a1`. Treat this as an HTTP demonstration project, not evidence of production scale.

The HTTP people handler flattens the optional result returned by the service, then converts the resulting missing-value error to `PersonNotFound` using `Effect.mapError`. Its API contract explicitly declares `PersonNotFound`. This is a concrete example of translating a generic absence into an operation-specific public failure at the HTTP boundary. [Handler](https://github.com/tim-smart/effect-http-play/blob/bb9e656329294f4f05827d20571ef110e9a421a1/src/People/Http.ts), [contract](https://github.com/tim-smart/effect-http-play/blob/bb9e656329294f4f05827d20571ef110e9a421a1/src/People/Api.ts).

The people and groups services take a different approach to infrastructure failures: after wrapping an operation in a SQL transaction they catch `SqlError` and convert it to a defect with `Effect.die`. They retain domain-specific missing-resource failures in the typed channel. This is classification at a boundary, not wrapping every error in another named expected error. [People service](https://github.com/tim-smart/effect-http-play/blob/bb9e656329294f4f05827d20571ef110e9a421a1/src/People.ts), [groups service](https://github.com/tim-smart/effect-http-play/blob/bb9e656329294f4f05827d20571ef110e9a421a1/src/Groups.ts).

The domain's `UserNotFound` schema carries HTTP status 404 directly, and account HTTP handlers use it without another transport wrapper. That is evidence that separate domain and wire error classes are an architectural choice, not an Effect requirement. It also couples the domain error definition to the HTTP schema package, a tradeoff Recount may deliberately avoid. [User domain schema](https://github.com/tim-smart/effect-http-play/blob/bb9e656329294f4f05827d20571ef110e9a421a1/src/Domain/User.ts), [account HTTP handlers](https://github.com/tim-smart/effect-http-play/blob/bb9e656329294f4f05827d20571ef110e9a421a1/src/Accounts/Http.ts).

## Official guidance on syntax

Effect documents `mapError` for pure error transformation and `catchTag`/`catchTags` for selective handling. Those operations coexist; a selective handler may itself fail. [Error-channel operations](https://effect.website/docs/v4/error-management/error-channel-operations), [expected errors](https://effect.website/docs/v4/error-management/expected-errors).

The official Effect language-service advertises a `catchAllToMapError` diagnostic: it recommends `mapError` when a catch-all callback only wraps the error with `Effect.fail`. This is narrow guidance about simplifying catch-all remapping, not a prohibition on selective `catchTag` remapping. [Language-service diagnostic implementation](https://github.com/Effect-TS/language-service/blob/5e4d380b6fcd20f048dd8d41515bcd9ea47ffda4/packages/language-service/src/diagnostics/catchAllToMapError.ts).

## Implications for Recount

These are design conclusions from the inspected examples:

- Translating infrastructure failures into an application-owned error and then into a transport error is a legitimate design, not an Effect anti-pattern.
- The Hazel example explicitly preserves errors across an intermediate layer; there is no requirement to rename errors at every layer.
- Consolidating repeated RPC mapping policy has a concrete application precedent.
- Error representation, internal cause retention, wire exposure, and defect policy are independent decisions. Copying another project's operators does not settle those decisions.
- Prefer `mapError` for a total pure mapping. Selective `catchTag` plus `Effect.fail` remains reasonable when its narrowing makes the intent clearer.
