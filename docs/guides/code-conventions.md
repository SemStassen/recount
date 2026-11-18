# Code conventions

Read this guide before changing code. [Architecture](../architecture.md) owns module boundaries. [Test support](testing.md) owns test placement and execution. Lint checks the mechanical rules, and its messages give the fix. This guide holds what lint cannot check.

## Names and types

- Name things for what they are, not their origin or a sample value. One function does one thing.
- Use the terms of [CONTEXT.md](../../CONTEXT.md) in every name: modules, Commands, Operations, RPC paths, tables, errors, variables, comments and UI copy. A term in an _Avoid_ list does not appear in a name.
- When the glossary has a verb for an action, use it for the Command, the Operation, the RPC path and the UI, such as `SuspendWorkspaceMember` or `v1/integration/connect`. Use `create`, `update` and `delete` only where the domain has no other verb.
- "Member" alone names the Workspace Role. Name the person `workspaceMember`, also in tests and comments. UI copy can say "member".
- UI copy uses the glossary words in plain English with sentence case: "Screen capture", "Enable screen capture". Capitalize glossary terms only in code, comments and docs.
- Name functions by their operation or result. Name predicate functions with `is` or `has`. Name a transition by its verb and entity, as the Command is: `archiveProject`, `acceptWorkspaceInvitation`, `suspendWorkspaceMember`, not `markWorkspaceInvitationAccepted`.
- Do not add “creates X unless you pass one” options.
- `make…` builds a value and saves nothing. It can return an Effect. `create…` names a domain operation that persists.
- Use PascalCase for types, classes, interfaces, schemas, branded IDs, service tags, errors and components. A schema and its type share one name. Objects that group these names also use PascalCase, such as `Icons.Check`.
- Use camelCase for other bindings: functions, hooks, layers, atoms, tables, resources and constants. Do not use SCREAMING_CASE.
- Property names follow their data, such as `Project.fields.name`. Preserve names required by a library, such as `export const Route`.
- Write acronyms as words: `HttpUrl`, `generateUuid`, `DesktopIpcError`.
- Write the full glossary term in a name, also when the type already says it: `projectHourlyRate`, not `projectRate`; `projectBurns`, not `burns`. The Hourly Rate and the Project Budget are amounts, so a binding that holds the amount takes the term's name. The entity that pairs a target with that amount is `HourlyRate` or `ProjectBudget`, and its amount type is `HourlyRateAmount` or `ProjectBudgetAmount`. A field inside an entity's own struct takes the short name its entity gives context for: `ProjectBurn.budget`, `HourlyRate.amount`.
- Name values for their contents: `project`, not `optionProject` or `nullableProject`. When you narrow an `Option` and use its value more than once, name the Option `maybeProject` and bind `const project = maybeProject.value`, then read fields from it (`project.budget`) instead of destructuring them. Name boolean properties as predicates unless an external shape sets the name.
- Put the unit in plain numeric names, such as `edgePixels` or `topPercent`. Use `Duration` for time spans where possible.
- A span between two `DateTime` instants is a `Period` (`{ start, end }` from kernel), on entities, payloads and UI state alike, not two loose fields such as `startedAt` and `stoppedAt`.
- Name files in kebab-case.
- Type from schemas, library runtime exports, or a `Record` over a literal union. Narrow with schemas or guards, not casts.
- Define each type once. Import or derive it, for example with `typeof X.Type` or schema fields. A protocol schema and its mapped server Command are deliberate copies at a contract seam.
- A domain function takes the whole entity when every caller has it. It takes `Pick<Entity, ...>` only when a caller reaches it with part of an entity, such as a row that selects a few columns or the actor's `role`. Inputs from different sources form a plain object type, such as `{ budget, spent }`.
- Compute a derived value with one pure domain function that server and client both call, such as `isProjectBudgetOverspent` or `projectBudgetSpentRatio`. Do not send it on the wire, keep it in an atom, or compute it again in another file.
- Store persisted and wire enums as names, such as `"monday"`, not numbers with conventional meanings.

## Services and Layers

- Keep each service in its own file, with its Shape and implementation together. Shared PostgreSQL adapters use `<service>.pg.ts` beside their contract's `<service>.ts` in runtime-server.
- Name adapter constants and factories `<token>[Implementation]Layer`. PostgreSQL adapters use `PgLayer`.

## Effect execution

- Use `Effect.fn` for service methods, Operations, RPC handlers, jobs and script entry points. Use `Effect.fnUntraced` for internal helpers, including seeds and harnesses. A helper that sends only one HTTP request or SQL query is untraced because the client already adds a span. Inline callbacks, such as `it.effect(() => Effect.gen(...))`, remain arrows.

## Failures and schemas

- Type a failure only when a caller recovers or the interface shows a specific message. All other failures die. Use `Effect.orDie` or `Effect.die`. The interface shows its generic retry. Do not log an error and replace it with a generic one.
- Handle a failure on its step when only that step needs different handling, or the flow continues after recovery.
- Handle failures at the operation's end when one handler covers the whole operation. In `Effect.fn`, use a trailing argument, such as `Effect.mapError(...)`. That argument also receives the function's inputs. Put it after the other trailing arguments, such as `withWorkspaceExecution`, so that it also covers them.
- Check whether end handling catches failures that already have the correct type. Put the handler on the step if it would wrap an error in another error of the same type.
- Text a person types is `Schema.Trim`: free text such as notes and summaries as is, names with `.check(Schema.isMinLength(1))` and a brand. Decoding trims, so forms and imports store no stray whitespace.
- Store settings that have defaults, such as User Preferences or Billing Settings, in an optional row. The entity schema declares the defaults with `withConstructorDefault`. Reads use `X.make({})` when no row exists, and saves upsert. Do not create the row together with its owner, and do not backfill it.
- Put any other default for a field a Patch can change on the Create Command: `notes: Spend.fields.notes.pipe(Schema.withConstructorDefault(...))`. The Patch then reuses the entity field (`Schema.optionalKey(Spend.fields.notes)`), so leaving it out keeps the stored value. An entity default is only for settings in an optional row and for fields no Patch changes, such as `archivedAt`.
- Take the columns of a query on a stored entity from the table or the entity, not from a hand-written list. Nothing checks a query's rows against its result schema, so a hand-written column list compiles without a new field and fails at runtime. Read with `select()` or `getTableColumns(table)`. Update with the whole row (`.set(row)`), also in an upsert (`onConflictDoUpdate({ target, set: row })`). Insert with `{ ...row, workspaceId }`. A projection reads only the columns its caller needs and decodes them with a private schema beside its `select`, built from the table's row codec (`Struct.pick(TimeEntryRow.fields, [...])`). Export a row codec only for a whole row.
- Keep RPC group internals private unless a caller needs them. Wire errors expose only recovery-relevant data.

## File order

- Put a file in this order: imports and re-exports, then the main exported component or function, then private helpers and sub-components in the order of first use.
- Define a value, such as StyleX `styles`, a schema or a lookup table, directly above its first use. Do not collect values at the top of the file. Function declarations hoist, so they can come after their callers.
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
