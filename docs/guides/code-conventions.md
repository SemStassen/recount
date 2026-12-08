# Code conventions

Read this guide before changing code. [Architecture](../architecture.md) owns module boundaries. [Test support](testing.md) owns test placement and execution. Lint checks the mechanical rules, and its messages give the fix. This guide holds what lint cannot check.

## Names and types

- Name things for what they are, not their origin or a sample value. One function does one thing.
- A Command is what a surface sends. A step that runs only inside another Command's Operation is not a Command. It takes the value it writes, such as a `ClientLink`, or a parameter type whose name does not end in `Command`, such as `NewWorkspaceMember`.
- Use the terms of [CONTEXT.md](../../CONTEXT.md) in every name: modules, Commands, Operations, RPC paths, tables, errors, variables, comments and UI copy. A term in an _Avoid_ list does not appear in a name.
- When the glossary has a verb for an action, use it for the Command, the Operation, the RPC path and the UI, such as `SuspendWorkspaceMember` or `integration/ConnectIntegration`. Use `create`, `update` and `delete` only where the domain has no other verb.
- "Member" alone names the Workspace Role. Name the person `workspaceMember`, also in tests and comments. UI copy can say "member".
- UI copy uses the glossary words in plain English with sentence case: "Screen capture", "Enable screen capture". Capitalize glossary terms only in code, comments and docs.
- Name functions by their operation or result. Name predicate functions with `is` or `has`.
- Do not add “creates X unless you pass one” options.
- `make…` builds a value and saves nothing. It can return an Effect. `create…` names a domain operation that persists.
- Use PascalCase for types, classes, interfaces, schemas, branded IDs, service tags, errors and components. A schema and its type share one name. Objects that group these names also use PascalCase, such as `Icons.Check`.
- Use camelCase for other bindings: functions, hooks, layers, atoms, tables, resources and constants. Do not use SCREAMING_CASE.
- Property names follow their data, such as `Project.fields.name`. Preserve names required by a library, such as `export const Route`.
- Write acronyms as words: `HttpUrl`, `generateUuid`, `DesktopIpcError`. Product names keep their own casing: `onMacOS`, not `onMacOs`.
- Write the full glossary term in a name, also when the type already says it: `projectHourlyRate`, not `projectRate`; `projectBurns`, not `burns`. The Hourly Rate and the Project Budget are amounts, so a binding that holds the amount takes the term's name. The entity that pairs a target with that amount is `HourlyRate` or `ProjectBudget`, and its amount type is `HourlyRateAmount` or `ProjectBudgetAmount`. A field inside an entity's own struct takes the short name its entity gives context for: `ProjectBurn.budget`, `HourlyRate.amount`.
- Name values for their contents: `project`, not `optionProject` or `nullableProject`. When you narrow an `Option` and use its value more than once, name the Option `maybeProject` and bind `const project = maybeProject.value`, then read fields from it (`project.budget`) instead of destructuring them. Name boolean properties as predicates unless an external shape sets the name.
- Put the unit in plain numeric names, such as `edgePixels` or `topPercent`. Use `Duration` for time spans where possible.
- Name files in kebab-case.
- Type from schemas, library runtime exports, or a `Record` over a literal union. Narrow with schemas or type predicates, not casts.
- Define each type once. Import or derive it, for example with `typeof X.Type` or schema fields. Shared domain schemas (entities, value objects, errors and Commands) live in `@recount/domain/<capability>` or `@recount/kernel`, and protocol contracts import them.
- A domain function takes the whole entity when every caller has it. It takes `Pick<Entity, ...>` only when a caller reaches it with part of an entity, such as a row that selects a few columns or the actor's `role`. Inputs from different sources form a plain object type, such as `{ budget, spent }`.
- Compute a derived value with one pure domain function that server and client both call, such as `isProjectBudgetOverspent` or `projectBudgetSpentRatio`. Do not send it on the wire, keep it in an atom, or compute it again in another file.
- Store persisted and wire enums as names, such as `"monday"`, not numbers with conventional meanings.

## Services and Layers

- Keep each service in its own file, with its Shape and implementation together. Shared PostgreSQL adapters use `<service>.pg.ts` beside their contract's `<service>.ts` in runtime-server.
- Pass the Shape as the second type argument of `Context.Service`: a named `<Service>Shape` interface or a derived type. Use the `{ make }` form, which infers the Shape, only for a service that wraps a vendor client whose type the vendor defines, such as the authentication clients and the Integration Provider API clients.
- Name adapter constants and factories `<token>[Implementation]Layer`. PostgreSQL adapters use `PgLayer`.

## Effect execution

- Use `Effect.fn` for service methods, RPC handlers, jobs and script entry points. Use `Effect.fnUntraced` for internal helpers, including seeds and harnesses. A helper that sends only one HTTP request or SQL query is untraced because the client already adds a span. Inline callbacks, such as `it.effect(() => Effect.gen(...))`, remain arrows.
- The body of a Command Operation is a plain generator function, and its builder traces it. `makeWorkspaceSyncOperation` names its span `Operation.<tag>`, such as `Operation.project/CreateProject`. `makeWorkspaceServerOnlyOperation` takes `*apply(command, context)` and an optional `*prepare(command)`. Their spans are `Operation.<tag>.apply` and `Operation.<tag>.prepare`. The access check runs under the dispatcher's span. The `Operation.` prefix distinguishes an Operation span from the RPC span of the same tag.
- Fibers share one process or Worker runtime and lose in-memory state when it exits. `Scope` attaches cleanup finalizers to a lifetime; it does not restart failed work or persist accepted work.
- `Effect.timeout` stops the caller's wait. An in-flight remote request or provider mutation can still finish on the receiver.
- `Effect.retry` runs the Effect again. Retry only idempotent reads, or writes whose receiver deduplicates an explicit idempotency key (such as `idempotencyKey` on `sync/push`).
- `Transaction.withTransaction` covers only SQL statements on that connection. Run external HTTP and mail calls outside the transaction so they do not hold the Workspace write order or repeat on rollback.

## Failures and schemas

- Type a failure only when a caller recovers or the interface shows a specific message. All other failures die. Use `Effect.orDie` or `Effect.die`. The interface shows its generic retry. Do not log an error and replace it with a generic one.
- Handle a failure on its step when only that step needs different handling, or the flow continues after recovery.
- Handle failures at the operation's end when one handler covers the whole operation. In `Effect.fn`, use a trailing argument, such as `Effect.mapError(...)`. That argument also receives the function's inputs. Put it after the other trailing arguments, such as `withWorkspaceExecution`, so that it also covers them.
- Check whether end handling catches failures that already have the correct type. Put the handler on the step if it would wrap an error in another error of the same type.
- Code holds domain values. Only a boundary converts: RPC protocol schemas, `defineIpcContract`, `makeJsonDocument`, row codecs and a form's schema. Decode by hand only what arrives untyped, such as route params and stored settings.
- Text a person types is `Schema.Trim`: free text such as notes and summaries as is, names with `.check(Schema.isMinLength(1))` and a brand. Decoding trims, so forms and imports store no stray whitespace.
- Store settings that have defaults, such as User Preferences or Billing Settings, in an optional row. The entity schema declares the defaults with `withConstructorDefault`. Reads use `X.make({})` when no row exists, and saves upsert. Do not create the row together with its owner, and do not backfill it.
- Put any other default for a field a Patch can change on the Create Command: `notes: Spend.fields.notes.pipe(Schema.withConstructorDefault(...))`. The Patch then reuses the entity field (`Schema.optionalKey(Spend.fields.notes)`), so leaving it out keeps the stored value. An entity default is only for settings in an optional row and for fields no Patch changes, such as `archivedAt`.
- Take the columns of a query on a stored entity from the table or the entity, not from a hand-written list. Nothing checks a query's rows against its result schema, so a hand-written column list compiles without a new field and fails at runtime. Read with `select()` or `getTableColumns(table)`. Update with the whole row (`.set(row)`), also in an upsert (`onConflictDoUpdate({ target, set: row })`). Insert with `{ ...row, workspaceId }`. A projection reads only the columns its caller needs and decodes them with a private schema beside its `select`, built from entity fields and the column codecs of the table's `x-row.ts`. Select a value object stored in several columns as one nested object and decode it with the value object's own codec (`interval: TimeRangeFromDate` from the kernel). Export a row codec only for a whole row.
- Spell a closed set of names with `Schema.Literals`. Take a subset with `.pick`, list or offer the set with `.literals`, and map each name with `satisfies Record<X, ...>`.
- Choose a union's shape by what it holds. Variants of a value are `Schema.TaggedUnion` (`_tag`, PascalCase names). A stored lifecycle is a struct per state with a lowercase `status: Schema.Literal(...)` and `toTaggedUnion("status")`. A union keyed by an outside vocabulary keeps its own field, such as `toTaggedUnion("provider")`. State that never crosses a boundary is a TypeScript union on `kind`.
- No implicit state machines. Model state with distinct variants as an explicit union, so code cannot write an impossible state. Do not use boolean flags or optional fields that together encode a phase or allow invalid combinations. Follow the union shape rule above: use a Schema tagged union for domain values and state that crosses a boundary, and a TypeScript union on `kind` for state that never crosses a boundary. [ADR-0014](../adr/0014-invariants-live-on-values.md) owns where each invariant lives.
- Spell a discriminant with `Schema.Literal`. `toTaggedUnion` fails at load on a `.pick` of one name. Annotate a union before `toTaggedUnion`, because `.annotate` drops the helpers it adds.
- Check a typed union value with `match` or `isAnyOf([...])`, in statements as well as callbacks, not by comparing its `status` or `_tag`. A plain literal field that discriminates no union, such as a Workspace Invitation's `status`, is compared directly. `guards` takes `unknown` and parses the whole member, so a value that fails a field check takes the other branch (`recount/no-tagged-union-guards`). Decode unknown input with `Schema.is(X.cases.Y)`.
- Keep RPC group internals private unless a caller needs them. An error on the wire carries only what its caller sent or may read.

## File order

- Define everything before its first use, so a file reads bottom-up: imports and re-exports, then helpers, sub-components, types and values, then the main export last. `eslint/no-use-before-define` checks this for functions, classes and module-level values. In a TanStack route file, `export const Route` is the main export, so it comes last.
- Put each definition, such as StyleX `styles`, a schema or a helper, directly above its first use. Do not collect definitions at the top of the file.
- Mutual recursion has no valid order. Disable the rule on that line and give the reason. Do not restructure working code only to satisfy the rule.
- Export at the declaration: `export function X`, `export const x`. Re-export library parts at the top, such as `export { Dialog as DialogPrimitive } from "@base-ui/react/dialog"`. Do not add `export { ... }` lists at the end of a file.

## Implementation discipline

- Follow the [comment rules](../../AGENTS.md#comments).
- Use `if` with an early return when a condition joins checks with `&&` or `||`. Put the special case first and the general case last (a refusal, a missing value or a match before the fallback). Write each condition the way it reads aloud: `a && b` over `!x || !y`.
- When two paths must agree, both call one function that owns their shared rules.
- Merge two pieces of code only when they change for the same reasons. Code that looks the same but changes for different reasons stays duplicated, because one shared part would couple them. When you touch a shared part, check that its callers still change together. If they do not, split it.
- Pass each fact once. Do not pass a value separately when another argument already carries it.
- Prefer plain Effect and library idioms to helpers that only rename them. Use existing helpers before adding another.
- Before implementing sorting, upsert, form submit, redaction or another common need, inspect library docs and types for a built-in. Compile it before recommending it.
- Keep each feature's pieces close together. A Layer that only forwards its input is ceremony.
