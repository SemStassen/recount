# Code conventions

Read this guide before changing code. [Architecture](../architecture.md) owns module boundaries. [Test support](testing.md) owns test placement and execution. Rules marked `lint` have automated checks. Keep their semantic requirements and exceptions when a check covers only part of a rule.

## Names and types

- Name things for what they are, not their origin or a sample value. One function does one thing.
- Use the terms of [CONTEXT.md](../../CONTEXT.md) in every name: modules, Commands, Operations, RPC paths, tables, errors, variables, comments and UI copy. A term in an _Avoid_ list does not appear in a name.
- When the glossary has a verb for an action, use it for the Command, the Operation, the RPC path and the UI, such as `SuspendWorkspaceMember` or `v1/integration/connect`. Use `create`, `update` and `delete` only where the domain has no other verb.
- "Member" alone names the Workspace Role. Name the person `workspaceMember`, also in tests and comments. UI copy can say "member".
- UI copy uses the glossary words in plain English with sentence case: "Screen capture", "Enable screen capture". Capitalize glossary terms only in code, comments and docs.
- Name functions by their operation or result. Name predicate functions with `is` or `has`.
- Do not add “creates X unless you pass one” options.
- `make…` builds a value and saves nothing. It can return an Effect. `create…` names a domain operation that persists.
- Repository Shape methods start with `insert`, `update`, `upsert`, `delete`, `find`, `get` or `list`. (lint: `recount/repository-verbs`)
- Use PascalCase for types, classes, interfaces, schemas, branded IDs, service tags, errors and components. A schema and its type share one name. Objects that group these names also use PascalCase, such as `Icons.Check`.
- Use camelCase for other bindings: functions, hooks, layers, atoms, tables, resources and constants. Do not use SCREAMING_CASE.
- Property names follow their data, such as `Project.fields.name`. Preserve names required by a library, such as `export const Route`.
- Write acronyms as words: `HttpUrl`, `generateUuid`, `DesktopIpcError`.
- Write the full glossary term in a name, also when the type already says it: `projectHourlyRate`, not `projectRate`; `projectBurns`, not `burns`. The Hourly Rate and the Project Budget are amounts, so a binding that holds the amount takes the term's name. The entity that pairs a target with that amount is `HourlyRate` or `ProjectBudget`, and its amount type is `HourlyRateAmount` or `ProjectBudgetAmount`. A field inside an entity's own struct takes the short name its entity gives context for: `ProjectBurn.budget`, `HourlyRate.amount`.
- Name values for their contents: `project`, not `optionProject` or `nullableProject`. When you narrow an `Option` and use its value more than once, name the Option `maybeProject` and bind `const project = maybeProject.value`, then read fields from it (`project.budget`) instead of destructuring them. Name boolean properties as predicates unless an external shape sets the name.
- Put the unit in plain numeric names, such as `edgePixels` or `topPercent`. Use `Duration` for time spans where possible.
- Write RPC tags as `v<n>/<capability>/<operation>` in kebab-case, such as `v1/time-entry/list`. (lint: `recount/rpc-tag-case`)
- Name files in kebab-case. These binding and schema rules use `recount/identifier-case` where supported.
- Type from schemas, library runtime exports, or a `Record` over a literal union. Narrow with schemas or guards, not casts.
- Define each type once. Import or derive it, for example with `typeof X.Type` or schema fields. A protocol schema and its mapped server Command are deliberate copies at a contract seam.
- A domain function takes the whole entity when every caller has it. It takes `Pick<Entity, ...>` only when a caller reaches it with part of an entity, such as a row that selects a few columns or the actor's `role`. Inputs from different sources form a plain object type, such as `{ budget, spent }`.
- Compute a derived value with one pure domain function that server and client both call, such as `isProjectBudgetOverspent` or `projectBudgetSpentRatio`. Do not send it on the wire, keep it in an atom, or compute it again in another file.
- Store persisted and wire enums as names, such as `"monday"`, not numbers with conventional meanings.

## Services and Layers

- Keep each service in its own file, with its Shape and implementation together. Shared PostgreSQL adapters use `<service>.pg.ts` beside their contract's `<service>.ts` in runtime-server.
- Declare `interface <Service>Shape` above its class. Pass it to `Context.Service<Service, ServiceShape>()`. (lint: `recount/service-shape-interface`)
- Name Layer bindings in camelCase with a `Layer` suffix. (lint: `recount/layer-naming`)
- Name adapter constants and factories `<token>[Implementation]Layer`. PostgreSQL adapters use `PgLayer`.
- A service owns its default Layer as `static readonly layer` or `layer(options)`. Do not declare a separate default Layer constant beside the service. External contract adapters use named Layer constants. (lint: `recount/service-static-layer`)
- Return `Service.of({...})` from a Layer, with members inline so their parameters inherit the Shape types. Bind a member first only when the Layer also uses it. (lint: `recount/service-layer-of`)
- Read services from context or provide them to a scope. Do not pass a service Shape as a parameter or field. Use `Service.use` for one call. Actor facts can be parameters of pure rules. (lint: `recount/no-service-params`)
- Yield each service to a named constant at the generator's top. Do not nest service yields. (lint: `recount/no-inline-service-yield`)
- Name the constant after its service class in camelCase. Use the same name in every file. (lint: `recount/service-binding-name`)
- Key services `@recount/<package>/<ClassName>`. Capability keys use `@recount/<package>/<capability>/<ClassName>`. Protocol-version keys use `@recount/protocol/rpc/v<n>/<ClassName>`. (lint: `recount/service-key`)

## Effect execution

- Use `Effect.gen` or `Effect.fn` for logic with multiple inline steps. Reserve pipes for short operators. (lint: `recount/prefer-effect-gen`)
- Declare named Effect functions with `Effect.fn("Name.op")(function* (...) {...})` or `Effect.fnUntraced(function* (...) {...})`. Do not wrap `Effect.gen` in a named arrow function. (lint: `recount/prefer-effect-fn`)
- Use `Effect.fn` for service methods, Operations, RPC handlers, jobs and script entry points. Use `Effect.fnUntraced` for internal helpers, including seeds and harnesses. A helper that sends only one HTTP request or SQL query is untraced because the client already adds a span. Inline callbacks, such as `it.effect(() => Effect.gen(...))`, remain arrows.
- When a wrapper covers an entire `Effect.fn`, pass it as a trailing argument, such as `transaction.withTransaction(workspaceId)`. Do not nest a generator just to wrap its full body. (lint: `recount/effect-fn-wrapper-pipeable`)
- Run script and process entry points with `NodeRuntime.runMain` or `BunRuntime.runMain`. These handle interruption, finalizers and exit codes. Do not use top-level `await Effect.runPromise` or manual signal handlers. (lint: `recount/prefer-run-main`)
- Use Effect services for time, randomness, IDs, logging, timers and HTTP inside Effect code. Use `Clock` or `DateTime`, `Random`, `generateUuid`, `Effect.log`, `Effect.sleep` and `HttpClient`. Check Schema classes with `Schema.is`, not `instanceof`. Effect's strict lint preset enforces supported cases.
- Hold state in a service, `Ref` or atom. Do not use module-level `let` or `var`, which all callers share. (lint: `recount/no-module-level-mutable-state`)

## Failures and schemas

- Type a failure only when a caller recovers or the interface shows a specific message. All other failures die. Use `Effect.orDie` or `Effect.die`. The interface shows its generic retry. Do not log an error and replace it with a generic one.
- Keep failures in the error channel. Branch with `yield* Effect.result(...)`. Do not return a caught error as success. (lint: `recount/no-error-as-success`)
- Handle a failure on its step when only that step needs different handling, or the flow continues after recovery.
- Handle failures at the operation's end when one handler covers the whole operation. In `Effect.fn`, use a trailing argument, such as `Effect.mapError(...)`. That argument also receives the function's inputs. Put it after the other trailing arguments, such as `withWorkspaceExecution`, so that it also covers them.
- Check whether end handling catches failures that already have the correct type. Put the handler on the step if it would wrap an error in another error of the same type.
- Call schema decoders, encoders and guards where used: `Schema.decodeUnknownOption(DesktopVersion)(value)`. Do not bind a codec to a name. Name a long schema instead. (lint: `recount/no-bound-schema-codec`)
- Text a person types is `Schema.Trim`: free text such as notes and summaries as is, names with `.check(Schema.isMinLength(1))` and a brand. Decoding trims, so forms and imports store no stray whitespace.
- Store settings that have defaults, such as User Preferences or Billing Settings, in an optional row. The entity schema declares the defaults with `withConstructorDefault`. Reads use `X.make({})` when no row exists, and saves upsert. Do not create the row together with its owner, and do not backfill it.
- Put any other default for a field a Patch can change on the Create Command: `notes: Spend.fields.notes.pipe(Schema.withConstructorDefault(...))`. The Patch then reuses the entity field (`Schema.optionalKey(Spend.fields.notes)`), so leaving it out keeps the stored value. An entity default is only for settings in an optional row and for fields no Patch changes, such as `archivedAt`.
- Take the columns of a query on a stored entity from the table or the entity, not from a hand-written list. Nothing checks a query's rows against its result schema, so a hand-written column list compiles without a new field and fails at runtime. Read with `select()` or `getTableColumns(table)`. Update with the whole row (`.set(row)`), also in an upsert (`onConflictDoUpdate({ target, set: row })`). Insert with `{ ...row, workspaceId }`. A projection reads only the columns its caller needs and decodes them with a private schema beside its `select`, built from the table's row codec (`Struct.pick(TimeEntryRow.fields, [...])`). Export a row codec only for a whole row.
- Keep RPC group internals private unless a caller needs them. Wire errors expose only recovery-relevant data.

## File order

- Put a file in this order: imports and re-exports, then the main exported component or function, then private helpers and sub-components in the order of first use.
- Define a value, such as StyleX `styles`, a schema or a lookup table, directly above its first use. Do not collect values at the top of the file. A component puts its Props interface first, then its `styles`, then the component. Function declarations hoist, so they can come after their callers. (lint: `eslint/no-use-before-define`)
- Export at the declaration: `export function X`, `export const x`. Re-export library parts at the top, such as `export { Dialog as DialogPrimitive } from "@base-ui/react/dialog"`. Do not add `export { ... }` lists at the end of a file.
- Use named exports. Use a default export only where a tool loads it, such as `vite.config.ts`, a Worker or an Alchemy stack. (lint: `import/no-default-export`)
- Declare named functions with `function` or an arrow function. Do not assign a `function` expression to a constant. (lint: `eslint/func-style`)

## Implementation discipline

- Follow the [comment rules](../../AGENTS.md#comments).
- Give every lint disable directive a reason that names its safe boundary or invariant, and remove it once it suppresses nothing. (lint: `recount/directive-reason`, `reportUnusedDisableDirectives`)
- Bind awaited and yielded values before passing them to another call. (lint: `recount/no-await-in-arguments`, `effecttsgo/yield-in-call-argument`)
- Do not test a string, number, Promise or Effect for truthiness: compare it (`!== ""`, `> 0`) or await or yield it first. A value that can be null or undefined may be tested directly or with `== null`. (lint: `typescript/strict-boolean-expressions`)
- Use `if` with an early return when a condition joins checks with `&&` or `||`, or when a branch needs more than one line. Put the special case first and the general case last (a refusal, a missing value or a match before the fallback), and write each condition the way it reads aloud: `a && b` over `!x || !y`. Keep a ternary for a short choice between two values, and for JSX. (lint: `recount/no-compound-ternary`)
- When two paths must agree, both call one function that owns their shared rules.
- Merge two pieces of code only when they change for the same reasons. Code that looks the same but changes for different reasons stays duplicated, because one shared part would couple them. When you touch a shared part, check that its callers still change together. If they do not, split it.
- Pass each fact once. Do not pass a value separately when another argument already carries it.
- Prefer plain Effect and library idioms to helpers that only rename them. Use existing helpers before adding another.
- Before implementing sorting, upsert, form submit, redaction or another common need, inspect library docs and types for a built-in. Compile it before recommending it.
- Keep each feature's pieces close together. A Layer that only forwards its input is ceremony.
