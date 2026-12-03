# Test support

- When to add tests: [testing scope](../../AGENTS.md#testing-scope).
- Why helpers have this shape: [ADR-0010](../adr/0010-package-owned-test-support-and-explicit-fidelity.md).

## Placement and public surfaces

A test sits in `src` only when it exercises one file. Mirror that file's name and import only it, libraries and fixtures. Put every other test in the package's `tests/` directory, grouped by capability. Name test support by what it gives:

- A fixture is a value. Its builder is pure and named `make…`, such as `makeProjectFixture`. Put it in `fixtures/`.
- A seed is a stored row. Its Effect writes and is named `seed…`, such as `seedProject`. Put it in the package's `seed/` directory, because tests and preview deployments both use it.
- A harness is a resource with a lifetime, such as a database or a process. Put it in `harness/`.

In packages, only tests, seeds and fixtures import from `seed/` or `fixtures/`; `import-ownership` enforces this. The [preview database seed](../../stacks/recount/preview-database/seed.ts) also imports seeds. Name process-spawning tests `*.process.test.ts`.

Test the public surface. Do not export a value only for a test. If logic needs its own test, move it into a module that production code imports. A type that names part of a public signature can be exported for tests. `knip --production --exclude types` enforces production exports. `ready` also fails on unused exports of entry points (barrels and package `exports`). `packages/ui` is excluded, because it exports the full API of each component.

## Test structure

The name of test-support directories and subpaths is `tests`. Helpers are ordinary `.ts` files. Do not export helpers from a `*.test.ts` file.

- Tests import from `@effect/vitest`, which adds `it.effect` and `it.prop`. Frontend packages (`app-ui`, `ui`) use plain Vitest from `vite-plus/test`, because `vi.mock` hoists only from that import. A frontend property test imports from `@effect/vitest`.
- Do not name tuple elements of a table case that only the title uses (`([, reason]) =>`).

Share a helper when repeated setup has the same meaning. Keep these visible in the test: unusual relationships, malformed payloads, the action under test, and the assertions.

## Server: real storage and explicit Workspace authority

- [`@recount/db/tests/harness/pglite`](../../packages/db/tests/harness/pglite.ts) supplies a fresh, migrated PGlite `Database` and the real SQL `Transaction` on each acquisition. A Vitest global setup ([`pglite-setup.ts`](../../packages/db/tests/harness/pglite-setup.ts)) migrates once for each run. Each package that uses it lists it in its `vite.config.ts`. The setup gives the workers the files of the migrated data directory. Each acquisition copies them into its own in-memory filesystem. Thus no test migrates, unpacks an archive, or shares a database. The scope closes the database.
- [Seeds](../../packages/runtime-server/seed) store the data that a test starts from. They also store the demo data of [preview deployments](../../stacks/recount/preview-database/seed.ts). A seed is an Effect over `Database`. It builds the entity with the builder of that entity, writes it, and returns it.
- Each entity has one fixture builder with its defaults in [domain fixtures](../../packages/domain/fixtures), such as `makeProjectFixture({ name: "Website redesign" })`. Tests that need a value and seeds both build through it, so each default lives in one place. A seed takes the same fields: `seedProject({ workspace, clientId: client.id })`.
  - Seeds require parents and roles. A Workspace-scoped seed takes its Workspace. `seedUserWithWorkspaceMembership({ workspace, role })` returns a `SeededWorkspaceMember`: `user`, `activeWorkspaceMember` and `actor`.
  - All other fields default to the plain valid state of the domain. A test passes only the values that it is about, so each value that it writes is important.
  - Types do not tie a parent to a Workspace. A Client from a different Workspace type-checks. Only the Workspace-scoped foreign keys reject it.
  - Add a seed only when a test must start from that entity.
- [`pgliteRuntimeTestLayer`](../../packages/runtime-server/tests/harness/runtime.ts) provides fresh, migrated PGlite storage on each provide. Its `Mailer` and `Encryption` die when called. A test that sends mail or encrypts provides its own before the layer. A test that expects one kind of mail spreads the exported `unexpectedMailer` and replaces that one method.
- `asWorkspaceMember(member)` runs an effect through the production `workspaceExecutionLayer`, bound to the `WorkspaceActor` and `UserActor` of a seeded member. `asUser(user)` does the same with `userExecutionLayer`, for a person without Workspace authority, such as an invitation recipient. A test that provides an actor itself builds it with [`makeUserActor`](../../packages/runtime-server/tests/fixtures/user-actor.ts). A test that needs a Time Entry as input builds it with [`makeTimeEntryFixture`](../../packages/domain/fixtures/time-entry.ts) and sets only the fields it asserts on.

Seed the world, act as one person, then assert:

```ts
it.effect("a member cannot archive another Workspace's Activity", () =>
  Effect.gen(function* () {
    const workspace = yield* seedWorkspace();
    const selfWorkspaceMember = yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "member",
    });
    const otherWorkspaceActivity = yield* seedActivity({
      workspace: yield* seedWorkspace(),
    });

    const error = yield* dispatchAsWorkspaceMember(selfWorkspaceMember)(
      ArchiveActivityCommand.make({ activityId: otherWorkspaceActivity.id })
    ).pipe(Effect.flip);

    expect(error).toStrictEqual(
      new ActivityNotFoundError({ activityId: otherWorkspaceActivity.id })
    );
  }).pipe(Effect.provide(pgliteRuntimeTestLayer))
);
```

When several tests share a world, they share a `setup` Effect. It seeds the world and returns the values that the tests use. Each test runs it in its own fresh storage. Name seeded values by their role in the test, not with sample names. Examples are `workspaceClient`, `otherWorkspaceArchivedClient`, `projectWithClient`, `entryOwner` and `adminMember`. Thus a reader knows what each value is without a look at the setup.

Seeds write rows directly, with no actor. They do not call operations, for these reasons:

- A test of `archive` must not depend on `create`.
- One actor cannot get to some starting states, such as the rows of a different Workspace.

A test runs a Command of either lane through `dispatchAsWorkspaceMember(member)(command)`, which wraps it in a new envelope and takes the same path as its push or RPC. A test of a plain RPC calls the service method that its handler calls, as the acting person: `WorkspaceCreationOperations.pipe(Effect.flatMap(...), asUser(user))`, or `SupportOperations` under `asWorkspaceMember(member)`. A test of a retry or a reused `idempotencyKey` delivers one envelope several times through `deliverAsWorkspaceMember(member)(envelope)`. Only the dispatcher reaches Command Operations, so a test does not get `ClientSyncOperations` or `ImportServerOnlyOperations` from `asWorkspaceMember`. Services capture their actor when they are built. Thus a test that reads as one person binds its queries once (`yield* ClientQueries.pipe(asWorkspaceMember(ownerWorkspaceMember))`). A test that changes between people wraps each effect (`read.pipe(asWorkspaceMember(memberWithEntry))`). `asWorkspaceMember` uses the database of the caller, so several people act on one database. A new `WorkspaceActor` on an operation that is already built does not bind its repositories again. Refer to [the ownership tests](../../packages/runtime-server/tests/time-entry/ownership.test.ts).

A test about a substituted dependency assembles that graph itself. For example, the invitation rollback test does this with a failing repository. To expect or fail `Mailer`, `Encryption` or `RateLimits`, provide it before `Effect.provide(pgliteRuntimeTestLayer)`. `asWorkspaceMember` selects authority. It does not authenticate. Request-composition tests use the real backend wrapper ([example](../../packages/runtime-server/tests/execution/request-execution.test.ts)).

A test of what an RPC answers with calls `appRpcClientAs(user)`. It runs the production handlers and middleware with only the session replaced, so Workspace access, returned domain errors and the error boundary behave as they do behind HTTP. Pass `inWorkspace(workspaceId)` to a Workspace RPC. Refer to [the wire error tests](../../packages/runtime-server/tests/rpc/wire-errors.test.ts).

A Map repository or an identity `Transaction` stub proves nothing about Workspace predicates, constraints or rollback. Use the real adapters.

### Native PostgreSQL: concurrent transactions

PGlite runs the real PostgreSQL engine, but it has one connection. Thus it cannot run two transactions at the same time, and a lock in it never waits. For a test that needs several connections, such as a lock or a race between two operations, provide `postgresRuntimeTestLayer` in place of `pgliteRuntimeTestLayer`. Seeds, `asWorkspaceMember` and the production graph stay the same. On `pgliteRuntimeTestLayer`, a test that starts a transaction while another one is open fails, so a race test cannot pass on PGlite by mistake.

A race test must not depend on timing. Two forked operations can still run one after the other. Hold the lock in the test, start the operations, and check in `pg_locks` that all of them wait before you release it.

- [`postgres-setup.ts`](../../packages/db/tests/harness/postgres-setup.ts) starts a temporary PostgreSQL 18 container in Docker for each run, and migrates a template database once. Each test copies the template into a new database.
- Only tests that provide `postgresRuntimeTestLayer` need a running Docker daemon. Without one, those tests fail with that reason and the rest of the run passes. Use native PostgreSQL only for behavior that PGlite cannot show. Refer to [the concurrent import test](../../packages/runtime-server/tests/import/concurrent-import.test.ts).

## Desktop: a harness for failure conditions

Desktop tests cover the failures that a user sees:

- capture that runs without consent
- a crash that leaves Screenpipe capturing
- a renderer that gets access to the main process
- history that hangs

Do not add a test that only restates the implementation.

Tests that spawn processes run in their own Vitest project, so `vp test run --project unit` stays fast. The harness has four parts:

- [Fake Electron](../../apps/desktop/tests/harness/electron.ts): Vitest aliases `electron` to it, so no test mocks Electron. Operate it as a user does, and wait on `waitFor`, which does not poll.
- [Scripted Recorder](../../apps/desktop/tests/harness/recorder.ts): the real Recorder over a scripted engine. Its ordered log shows what opened, started, stopped and failed.
- [Fake Screenpipe](../../apps/desktop/tests/harness/screenpipe/fake-screenpipe.ts): a fake engine with the same arguments, port and API key. A mode selects its incorrect behavior. It proves that Recount sends its PID, not that the Screenpipe watcher works.
- [Recorder host](../../apps/desktop/tests/harness/screenpipe/recorder-host-process.ts): the production Recorder in its own process, so a test can kill it as a crash does.

```ts
it.effect("capture starts only when the user enables it", () =>
  Effect.gen(function* () {
    const harness = yield* makeRecorderHarness();
    yield* harness.awaitStatus({ historyAvailability: "available" });

    yield* harness.recorder.setCaptureEnabled(true);
    yield* harness.awaitStatus({ capture: CaptureStatus.cases.Ready.make({}) });

    expect(yield* harness.log).toStrictEqual([
      "engine opened",
      "capture started (request)",
    ]);
  })
);
```

- Keep the real implementation of the subject of the test. IPC tests keep real registration, sender checks, decoding and request scopes. Recorder tests keep the real Recorder and script only the engine.
- Wait for events, not time. Use `awaitStatus`, `waitFor`, `Deferred` or `TestClock`. Use polling only for the exit of a different process, because nothing signals it. Keep the polling bounded.
- Each acquired resource belongs to the test scope. A harness that starts in one test must not leak into the next test.

## Frontend: one fake server

- [`fakeAtomRpcClient`](../../packages/app-ui/tests/harness/rpc-client.ts) answers the RPCs a test names, typed by each RPC's payload, success and errors. It records every call, and an RPC without a handler dies. Assert on `calls`.
- [`testAppLayer`](../../packages/app-ui/tests/harness/test-app-layer.ts) is the app layer of a test: the fakes it is given, and for every other app service one that dies when called. Give it to the atoms with `Atom.initialValue(appAtomRuntime.layer, testAppLayer(fakes))` in the test registry ([rpc.test.ts](../../packages/app-ui/tests/atoms/rpc.test.ts)). Do not mock `runtime/runtime.ts` to change a service.
- A test of the HTTP transport itself provides a fake `FetchHttpClient.Fetch`, such as `answerEveryRequest`, instead of stubbing the global `fetch`. To run its retries under the test clock, use `exitWhileTimePasses`, which also waits for each fake answer.
- Do not use MSW. Effect's `HttpClient` and RPC client are already Layers, so a fake at the network would repeat the RPC wire format by hand.

## Lifetime and runner rules

- Limit PGlite suites to two workers. Concurrent WASM database startup can exceed the five-second test budget, even when packages run sequentially.
- Server suites and lint rule tests run with `isolate: false`, so test files in one worker share imported modules. This is safe because lint forbids module-level mutable state. Frontend and desktop suites keep isolation, because their `vi.mock` calls and the fake Electron would leak between files.
- Test a lint rule with [`ruleTester`](../../tools/oxlint/recount/tests/rule-tester.ts). It runs the rule in process. It does not apply `oxlint-disable` comments, so do not test them there.
- Use `it.effect` for controlled Effect time and test services. Use `it.live` only when real scheduling is the subject. Native `Date`, Vitest timers and the Effect clock are not interchangeable.
- In Effect 4, `it.effect` scopes each test. **`layer(...)` and `it.layer(...)` share acquired services across their block**, although each inner test has its own scope. Do not move stateful tests to those blocks without an explicit reset or isolation strategy.
- Pair acquisition with cleanup before assertions. Close runtimes, fibers, servers or child processes before you remove their files. Do not use arbitrary sleeps as readiness signals.
- Frontend tests have three levels and no more. Pure functions and schemas get plain tests. Effects (actions, the outbox, write functions) get `it.effect` with test Layers and no React. Components get a test only where the behavior is in the wiring. Such a test mocks only the modules that reach the server or the app runtime, such as `use-runner.ts` and the query atoms, and keeps the real form, editor and atoms ([interaction-state.test.tsx](../../packages/app-ui/tests/calendar/interaction/interaction-state.test.tsx)). When a wiring bug first escapes, component tests render under `RegistryContext.Provider` with `AtomRegistry.make({ initialValues })` instead of these mocks.
- Pure schemas, entity functions, synchronous atoms and value utilities need no test Layers. Test a domain rule next to its file (for example [`sync-commands.test.ts`](../../packages/domain/src/time-entry/sync-commands.test.ts)).
- Choose the test shape that matches the guarantee: `it.prop` or `it.effect.prop` over Schema inputs when a rule holds across inputs (for example [`date-time.test.ts`](../../packages/app-ui/src/lib/date-time.test.ts)), command sequences or harnesses for stateful lifecycles and races, and one example test for an adapter seam.
- Before you keep a new behavioral or property test, break the guarded behavior in the code, run the test to confirm that it fails, and restore the code.
