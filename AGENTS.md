# Recount Agent Notes

Recount is pre-release with no installed users: replace things cleanly, without backward-compatibility aliases or data migrations, unless asked.

## Commits and pull requests

- Leave changes uncommitted until the user authorizes a commit for the current work. Finished work, passing checks, or a skill that says to commit do not grant it.
- Commit subjects are Conventional Commits with a scope: `type(scope): summary`, such as `refactor(calendar): name the interval proposal module`. The scope is the capability, app, or tool (`calendar`, `desktop`, `screenpipe`, `repo`).
- Make one pull request for each coherent change. Put related follow-ups in the same pull request.
- There is no CI. Run `vp run ready` before marking a pull request ready, plus `vp run ready:all` on macOS for native changes, and say in the description what ran.

## Screenpipe licensing constraint

`apps/desktop/native/screenpipe/` is Recount's own Screenpipe fork, based on the final MIT-licensed core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Modify, fix and extend it freely, preserving its MIT license and attribution notices.

The next upstream commit, `81e412ff5315dd7f6e270bed1911fadb2de5dc44`, moved Screenpipe to a commercial license. Never merge, cherry-pick, copy or otherwise import official Screenpipe code from after that boundary (upstream main, newer tags or releases), and never treat its `ee/` directory as MIT. An exception needs explicit human approval and a licensing review.

## Tooling

- Use `vp` instead of raw Vite, Vitest, Oxlint or Oxfmt, and Bun for packages.
- Run `vp check` after code changes. `vp run ready` verifies JavaScript and TypeScript. After native changes, run the related `@recount/desktop#native:*` tasks or `vp run ready:all` (macOS with the macOS 26 SDK).
- `vp run dev` starts PostgreSQL, the API and web. Setup details: [development](docs/guides/development.md).
- `packages/app-ui/src/routeTree.gen.ts` is generated: run `vp run @recount/app-ui#generate-routes` after route changes. Keep all generated code generator-owned.

## Testing scope

Add tests when asked, or when substantial domain logic, security, data integrity, or a nontrivial regression needs lasting coverage. Small UI, copy, styling, configuration and refactoring changes rely on `vp check` and the existing tests. Keep test work proportional: no new fixtures, infrastructure or build config just to test a small change. [Test support](docs/guides/testing.md) covers how to write them.

## Architecture

The [task map](docs/README.md) points to the code, guide and tests for each kind of change. [CONTEXT.md](CONTEXT.md) defines domain terms. Before changing ownership, Commands, ports, queries, transport, execution scope or host interfaces, read [architecture](docs/architecture.md) and the ADRs it links.

- **Vendors.** Lock-in is acceptable when it makes the system simpler. Before you build infrastructure, look for a Cloudflare product that the pinned Alchemy version supports. Then look at the other Alchemy providers. Keep vendor SDKs at application and infrastructure edges. Add portability abstractions only for a specific requirement.
- **Client/server seam.** Capability modules stay runtime-agnostic, so a future client can run the same Operations against local rows for optimistic results. Today the server is the only executor. Clients write only by pushing Sync Commands ([ADR-0012](docs/adr/0012-one-write-path-through-the-command-log.md)). The local rows, the persistent Command Outbox and optimistic apply are not built yet.

## Conventions

- Layer constants are `<token>[Implementation]Layer`, Layer factories `<token>[Implementation]Layer(...)`, colocated defaults `.layer` or `.layer(options)`. PostgreSQL adapters use `PgLayer`.
- Each service has its own file named after it, with its Shape and implementation together. PostgreSQL implementations of shared contracts are `<service>.pg.ts` in runtime-server, beside the contract's `<service>.ts`.
- Entry points: a capability's `index.ts` serves consumers, `ports.ts` exports executor-supplied contracts and codecs, runtime `adapters.ts` exports concrete implementations, and `composition.ts` wires dependencies in execution roots and test setup.
- Imports between capabilities use public entry points, `/ports` or `/adapters`. Production modules do not import test support. `recount/import-ownership` enforces this.
- A test sits in `src` only when it exercises one file: it mirrors that file's name and imports only it and libraries. Every other test goes in the package's `tests/` directory, by capability: `fixtures` holds values, `harness` owns anything with a lifetime. Seeds, Effects that store starting data, sit in the package's `seed/` directory because tests and preview deployments both use them. Tests that spawn processes are `*.process.test.ts`.
- Do not export a value only for a test. Tests use the public surface of a module. If logic needs its own test, move it into its own module that production code imports. A type that names part of a public signature can be exported for tests. `knip --production --exclude types` enforces this rule.
- `TimeTracking` and `time-tracking` name the capability. `TimeEntry` and `time-entry` name the entity. `timeEntries` names collections and persistence bindings.
- RPC group internals stay private unless a caller needs them. Wire errors expose only recovery-relevant data.
- Task guides:
  - [frontend](docs/guides/frontend.md): forms, query state, routes and UI composition
  - [StyleX](docs/guides/stylex.md)
  - [time zones](docs/guides/time-zones.md): time fields, day bounds and display zones

## Documentation

Do not change docs unless someone asks, or unless a change makes existing guidance incorrect. Then edit only the affected lines. Docs hold what the code cannot show: ownership, reasons and gotchas. Commands, exports and file lists stay in manifests and source. Give each fact one location and link to it from other places:

- glossary in `CONTEXT.md`
- rules in `AGENTS.md`
- current structure in `docs/architecture.md`
- decisions in `docs/adr/`
- task guidance in `docs/guides/`
- entry points in package READMEs

Use relative links and run `vp run docs:check`. It verifies only local paths.

Write docs, comments and PR text in [Simplified Technical English](https://en.wikipedia.org/wiki/Simplified_Technical_English):

- Use short sentences: up to 20 words for an instruction, up to 25 for a description. Put one idea in each sentence.
- Use the active voice and the simple present tense. Write rules as instructions: "Do not export…", not "Nothing is exported…".
- Use one word for one meaning. Keep code names and the glossary terms of `CONTEXT.md` as they are.
- Prefer simple verbs to phrasal verbs: "send", not "hand over"; "read again", not "re-read".
- Use a numbered list for steps and a bulleted list for conditions or options. Do not join clauses with semicolons.
- Write the reason, not a comparison with a different product.

## Review standards

Check each change against these rules before you send it. `recount/*` Oxlint rules enforce the rules marked (lint). When a rule is broken more than once and can be checked mechanically, add an Oxlint rule in `tools/oxlint/recount/`. Do not add a lint rule for a one-off mistake.

When review feedback names a pattern, search the full codebase and fix every instance in the same change. Say how many instances you fixed.

Before you add a name, a helper or a page, search for how the codebase already does the same thing. Use the existing form, or replace every instance in the same change. Repetition is fine: extract a shared part only when it names a shared concept or guards an invariant.

- Every new file, helper, hook, option, test or plugin serves a caller or failure that exists today. Delete the rest.
- Comment only non-obvious behavior or choices. No comments that restate a name, type or the next line.
- Names say what a thing is, not where it came from or a sample value. One function does one thing. Do not add "creates X unless you pass one" options.
- `make…` builds a value, directly or as an Effect, and saves nothing (`makeCompletedTimeEntry`, `makeReportCatalog`). `create…` is a domain operation that persists (`TimeTrackingOperations.createCompletedTimeEntry`, `createProjectMutation`).
- Repository Shape methods start with a storage verb: `insert`, `update`, `upsert`, `delete`, `find`, `get` or `list`. (lint: `recount/repository-verbs`)
- Use PascalCase for a name that is a type: you can use it after `:`, with `new`, as `<X />` or as `typeof X.Type`. This includes classes, interfaces, type aliases, schemas, branded ids, service tags, errors and components. A schema and its type share one name (`const Project`, `type Project`). Use PascalCase also for an object that groups such names like a module (`Icons.Check`, `TimeTrackingPolicy.canStopTimer`). (lint: `recount/identifier-case` for schemas)
- Use camelCase for all other names: functions, hooks, layers, atoms, tables, resources and constants. Do not use SCREAMING_CASE, because `const` already marks a fixed value. Put the unit in the name of a plain number (`edgePixels`). Use a `Duration` for a span of time where the code can (`Duration.days(14)`). (lint: `recount/identifier-case`)
- Property names follow the data they describe (`Project.fields.name`). A name that a library requires stays as the library wants it (`export const Route`).
- Write acronyms as words: `HttpUrl`, `generateUuid`, `DesktopIpcError`. (lint: `recount/identifier-case`)
- Name a value for what it holds, not for its type: `timer`, not `maybeTimer` or `optionTimer`. Name a boolean property as a predicate (`isCaptureEnabled`), unless an external shape sets the name. (lint: `recount/identifier-case` for bindings)
- Name files in kebab-case.
- Variables that hold a Layer are camelCase and end in `Layer`. (lint: `recount/layer-naming`)
- Declare the shape of a service as `interface <Service>Shape` above the class. Pass it to `Context.Service<Service, ServiceShape>()`. (lint: `recount/service-shape-interface`)
- Declare the props of a component as `interface <Component>Props` above the component. Do not write the props type inline, and do not share one props interface between components. A component can take a library props type or a generic derivation (`BaseProps<ComponentProps<"div">>`) as it is. (lint: `recount/component-props-interface`)
- A service owns its layer as `static readonly layer` on its class (`Store.layer`). Do not put a `storeLayer` const next to it. A layer for a contract from a different file, such as a `<service>.pg.ts` adapter, is a `<token><Implementation>Layer` const. (lint: `recount/service-static-layer`)
- A layer returns `Service.of({...})`, with each member written inline. Thus the parameters get their types from the shape. Make a member a const first only if the layer also uses it. (lint: `recount/service-layer-of`)
- Read Effect services from context (`yield* Service`, or provide them to a scope). Do not pass a service's Shape as a parameter or field. To run one call against a service, use `Service.use`. An actor holds facts about the caller, so pure rules can take it. (lint: `recount/no-service-params`)
- Yield each service into a named const at the top of the generator (`const store = yield* Store;`). Do not write `yield* (yield* Store).get`. (lint: `recount/no-inline-service-yield`)
- Name the const after the service class in camelCase (`const workspaceMemberOperations = yield* WorkspaceMemberOperations;`, `const fileSystem = yield* FileSystem.FileSystem;`). One service has one name in every file. (lint: `recount/service-binding-name`)
- Key a service `@recount/<package>/<ClassName>`. In a capability, key it `@recount/<package>/<capability>/<ClassName>`; in a protocol version, `@recount/protocol/rpc/v<n>/<ClassName>`. (lint: `recount/service-key`)
- Type a failure only if the interface shows a specific message for it, or a caller recovers from it. All other failures die (`Effect.orDie`, `Effect.die`), and the interface shows its generic retry. Do not log an error and then replace it with a generic one.
- Write Effect logic with more than one inline step as `Effect.gen` or `Effect.fn`. Use pipes only for short operators such as `orDie` and `withSpan`. (lint: `recount/prefer-effect-gen`)
- Write a named function that returns an Effect as `Effect.fn("Name.op")(function* (...) {...})`, or as `Effect.fnUntraced(function* (...) {...})`. Do not write `(...) => Effect.gen(...)`. Use `Effect.fn` for named units of work: service and Operations methods, RPC handlers, jobs and script entry points. Use `Effect.fnUntraced` for helpers inside them, including test seeds and harnesses. A helper that only sends one `HttpClient` request or SQL query is untraced, because those clients add their own span. Inline callbacks, such as `it.effect(() => Effect.gen(...))`, stay arrows. (lint: `recount/prefer-effect-fn`)
- Keep failures in the error channel. To branch on a result, use `yield* Effect.result(...)`. Do not use a catch that returns its error as a success. (lint: `recount/no-error-as-success`)
- Handle an error at the point where the handling applies:
  - On the step, if only the failure of that step gets different handling. Examples: each step maps to its own reason, the other steps already fail with the correct error, or the flow continues after recovery.
  - At the end of the operation, if one handling covers the full operation. Examples: domain errors that change at a boundary, or a full run that logs and recovers. In a function, write it as a trailing argument of `Effect.fn` (`Effect.fn("X.op")(function* () {...}, Effect.mapError(...))`), not as `(...) => Effect.gen(...).pipe(...)`. A trailing argument also gets the function's arguments: `(effect, input) => ...`.
  - Test: if the handling at the end also catches failures that already have the correct error, put it on the step. For example, a `mapError` to `ProviderError` at the end wraps a `ProviderError` from a step in a second `ProviderError`.
- When a wrapper covers the full body of an `Effect.fn`, such as `transaction.run`, pass it as a trailing argument: `Effect.fn("X.op")(function* () {...}, transaction.run)`. Do not write `return yield* transaction.run(Effect.gen(...))`. (lint: `recount/effect-fn-wrapper-pipeable`)
- Run a script or process entry point with `NodeRuntime.runMain` or `BunRuntime.runMain`. It interrupts on SIGINT and SIGTERM, runs finalizers and sets the exit code. Do not write `await Effect.runPromise(program)` at the top level, or handle signals by hand. (lint: `recount/prefer-run-main`)
- In the interface, report the result of an operation with `useExitToast`. Do not write an `Exit.match` that only adds toasts.
- Persisted and wire values describe themselves: store enums as names (`"monday"`), not numbers whose meaning lives in a convention.
- Give every lint disable directive a reason: `// oxlint-disable-next-line <rule> -- <reason>`. Name the invariant or boundary that makes the override safe. (lint: `recount/directive-reason`)
- Do not keep state in a module-level `let` or `var`. It is shared by every caller and every test; hold it in a service, a `Ref` or an atom. (lint: `recount/no-module-level-mutable-state`)
- In backend tests, run Effects through `it.effect` or `it.layer`, not `Effect.runPromise`. Frontend tests use plain Vitest. (lint: `recount/no-manual-effect-runtime-in-tests`)
- Use Effect's services for time, randomness, ids, logging, timers and HTTP inside Effect code: `Clock` or `DateTime`, `Random`, `generateUuid`, `Effect.log`, `Effect.sleep`, `HttpClient`. Check a Schema class with `Schema.is`, not `instanceof`. (lint: Effect's `strict` preset with its native rules)
- Bind an awaited value to a const before you pass it on: `const exit = await pushCommand(command);`, then `exitToast(exit, {...})`. Do not write `exitToast(await pushCommand(command), {...})`. (lint: `recount/no-await-in-arguments`)
- Give a condition a boolean. Compare a value that can be missing explicitly: `== null` when it can be null or undefined, otherwise `=== undefined` or `=== null`, and `!== ""` for a string. (lint: `effecttsgo/strict-boolean-expressions`)
- Call a Schema decoder, encoder or guard where it is used: `Schema.decodeUnknownOption(DesktopVersion)(value)`. Do not bind it to a name such as `decodeVersion`. If the schema is long, name the schema. (lint: `recount/no-bound-schema-codec`)
- Type from the source of truth (a schema, a library's runtime export, a `Record` over a literal union) and narrow with schemas or guards, not casts.
- Define each type once. Import or derive it (`typeof X.Type`, the schema's fields) instead of declaring its fields again. The only exception is a contract seam: a protocol schema and the server Command that it maps to are deliberate copies.
- Make decisions where they are owned: Queries shape views and never write, Operations own transactions, rules and defaults, repositories own storage. A layer that only forwards its input is ceremony.
- Operations read through their own repositories and other capabilities' lookup ports, and write to another capability through its Operations. Queries read with their own SQL and use no repositories, lookup ports or Operations. See docs/architecture.md. (lint: `recount/capability-roles`)
- When two paths must agree, such as a preview and the write that it predicts, both call one function that owns the shared rules.
- A function takes each fact once. If an argument already carries a value, do not also pass that value as a separate argument.
- Each Operation takes one parameter: its Command. A future client runtime will run pending Commands through the same Operations (ADR-0012), so the call must not depend on how a caller unpacks the Command. (lint: `recount/operation-takes-command`)
- Prefer plain Effect and library idioms to project helpers that only rename them. Use an existing helper before you write a new one. Before you write code for a common need (sorting, upsert, form submit, redaction), read the library's docs and types for a built-in, and compile it before you recommend it.
- Keep one feature's pieces close together, and verify user-facing behavior where it happens (a built page in a browser, running code that depends on a library's runtime), including the states the change didn't target (desktop when building mobile, closed when building open).
- A fix changes only what it fixes. Change the shape of an API as a separate step, with its own reason.
- Do not mention other apps or projects in code, docs or pull request text. Give the reason itself.
