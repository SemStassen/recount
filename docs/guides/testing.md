# Test support

Use existing checks and tests first. Add coverage for substantial behavior, integrity/security guarantees, or nontrivial regressions—not every UI change or refactor. The root [agent notes](../../AGENTS.md#testing-scope) define the scope policy.

All Recount test-support directories and package subpaths use **`tests`**, not `testing`. Reusable helpers are ordinary `.ts` files; do not import a `*.test.ts` file for its exports. Keep helpers package-local unless there is an actual cross-package consumer, and keep them out of production entry points.

Every test file has a top-level `describe`, and table cases use `it.each` (`it.effect.each` for Effect tests), with tuple elements only the title needs left unnamed (`([, reason]) =>`). The lint preset enforces both for plain Vitest tests and knows Effect's test functions.

## Three kinds of support

- **Fixtures** construct valid values or seed a coherent identity/scenario. They do not own a runtime or decide which actor should execute a request.
- **Test services** implement an existing dependency interface, with explicit behavior and optional test-only observations. The implementation under test stays real.
- **Harnesses** compose resources and own their lifetime through an Effect scope. Keep them focused on the collaboration being tested.

Share a helper when repeated setup has the same meaning. Keep unusual relationships, malformed wire payloads, the action under test, and assertions visible in the test. Small one-file helpers can remain local.

## Server: real storage and explicit Workspace authority

- [`@recount/db/tests/harness/pglite`](../../packages/db/tests/harness/pglite.ts) supplies a fresh, migrated PGlite `Database` and the real SQL `Transaction` implementation on each acquisition. A Vitest global setup ([`pglite-setup.ts`](../../packages/db/tests/harness/pglite-setup.ts)), listed in each using package's `vite.config.ts`, migrates once per run and hands workers the files of that migrated data directory. Each acquisition copies them into an in-memory filesystem of its own, so no test migrates, unpacks an archive, or shares a database with another, and the scope closes it.
- [`makeUserFixture`, `makeWorkspaceFixture`, and `makeWorkspaceMemberFixture`](../../packages/runtime-server/tests/fixtures/workspace.ts), exported through `@recount/runtime-server/tests/fixtures/workspace`, construct separate entities without writes. A Workspace contains no implicit User or membership. The membership constructor takes `{ workspace, user, role?, username? }`, defaults to the least-privileged `member` role, and returns the membership, its supplied User, and derived actor. Generated IDs avoid collisions.
- [`makeRuntimeTestHarness`](../../packages/runtime-server/tests/harness/runtime.ts), exported through `@recount/runtime-server/tests/harness/runtime`, accepts an explicit database Layer, Workspace groups with membership arrays, and still-unbound capability services. Its `layer` acquires infrastructure and seeds identities without selecting authority; `as(workspaceMember)` rebuilds actor-bound services per execution against that infrastructure. Each shared User is inserted once; inconsistent User definitions and wrongly grouped memberships fail setup. A Workspace may have no memberships, and the Workspace collection may be empty.

Construct people explicitly, then group their memberships under the Workspace. The same User can participate in several Workspaces through separate membership fixtures:

```ts
const workspace = makeWorkspaceFixture();
const alice = makeWorkspaceMemberFixture({
  workspace,
  user: makeUserFixture({ fullName: "Alice" }),
});
const bob = makeWorkspaceMemberFixture({
  workspace,
  user: makeUserFixture({ fullName: "Bob" }),
});

const harness = makeRuntimeTestHarness({
  database: pgliteDatabaseLayer,
  workspaces: [{ workspace, members: [alice, bob] }],
  services: Layer.merge(ActivityOperations.layer, ActivityQueries.layer).pipe(
    Layer.provide(ActivityRepositoryPgLayer)
  ),
});

it.effect("activity behavior", () =>
  scenario.pipe(harness.as(alice), Effect.provide(harness.layer))
);
```

This shares the **definition**, not a live database between tests. Capability-specific repositories, queries, and operations remain visible rather than hiding all capabilities and provider configuration in one app-wide test layer. Request-composition tests can use the real `WorkspaceExecutionLayer` via the existing backend wrapper and explicitly provide each request's actor; see [the backend example](../../apps/api/tests/rpc/with-workspace-execution.test.ts).

`harness.as(workspaceMember)` is an Effect transformer. It provides the same actor to service construction and the request body, preserves extra requirements, and reuses the caller's database/transaction services. It neither seeds identities nor creates another database. It is test authority selection, not authentication; use real middleware and transport when those are the subject. For several actors within one acquired environment:

```ts
const asAlice = harness.as(alice);
const asBob = harness.as(bob);

yield * read.pipe(asAlice);
yield * read.pipe(asBob);
```

Replacing `WorkspaceActor` on an already-built operation does not rebind the actor captured by its repositories. Do not supply Layers whose actor has already been hard-wired internally. [The ownership tests](../../packages/runtime-server/tests/time-tracking/ownership.test.ts) exercise repeated/concurrent actor switching, Member-filtered lists, and stop/edit/delete authorization with real operations and storage.

Use real adapters for Workspace predicates, persisted constraints, and nested rollback. A Map repository or an identity `Transaction.run` stub does not establish those guarantees. PGlite is real SQL, but PostgreSQL pool, locking, and deployment behavior may require a targeted native PostgreSQL test when those are the subject.

## Desktop: a harness for failure conditions

Desktop tests cover the failures a user would notice: capture running without consent, a crash that leaves Screenpipe capturing, a renderer reaching the main process, history that hangs. A test that only restates the implementation does not earn a place.

Placement follows the [test placement rule](../../AGENTS.md#conventions); tests that spawn processes are named `*.process.test.ts` and run in their own Vitest project, so `vp test run --project unit` stays fast.

The harness has four pieces:

- **Fake Electron.** Vitest aliases `electron` to [`tests/harness/electron.ts`](../../apps/desktop/tests/harness/electron.ts) and a setup file resets it after each test, so no test mocks Electron itself. `fakeElectron` drives it like a user (`press`, `invoke`, web contents `navigate`/`crash`, window `close`, menu `click`) and exposes what the app registered (`registrations()`), so a test can assert that quitting removed everything. `waitFor` resolves on the next matching change instead of polling.
- **Scripted Recorder.** [`makeRecorderHarness`](../../apps/desktop/tests/harness/recorder.ts) runs the real Recorder over a scripted engine and an in-memory preference store. Scripts decide per attempt whether the engine opens, capture starts, or either fails, hangs, or adds cleanup. The harness keeps an ordered log of what opened, started, stopped and failed, `awaitStatus` waits for a status, and `crashEngine`, `failCapture` and `shutdown` stand for the outside world.
- **Fake Screenpipe.** [`makeFakeScreenpipe`](../../apps/desktop/tests/harness/screenpipe/fake-screenpipe.ts) provides a spawner that runs [a fake engine](../../apps/desktop/tests/harness/screenpipe/fake-screenpipe-process.ts) in place of Screenpipe, with the same arguments, port and API key. The fake writes every start, request and owner exit to a JSON log, and a mode selects its misbehaviour (ignores SIGTERM, never ready, drops the first request, and so on). It imitates the watcher Screenpipe runs on the PID Recount passes, so a test covers that Recount passes it, not the watcher itself.
- **Recorder host.** [`recorder-host-process.ts`](../../apps/desktop/tests/harness/screenpipe/recorder-host-process.ts) runs the production Recorder over the fake in a process of its own and prints `ready`, so a test can kill it without finalizers, as a crash would.

```ts
it.effect("capture starts only when the user enables it", () =>
  Effect.gen(function* () {
    const harness = yield* makeRecorderHarness();
    yield* harness.awaitStatus({ historyAvailability: "available" });

    yield* harness.recorder.setCaptureEnabled(true);
    yield* harness.awaitStatus({ capture: { phase: "ready" } });

    expect(yield* harness.log).toStrictEqual([
      "engine opened",
      "capture started (request)",
    ]);
  })
);
```

- Keep the real implementation of whatever the test is about. IPC tests keep real registration, sender checks, decoding and request scopes; Recorder tests keep the real Recorder and script only the engine.
- Wait for events, not time. Use `awaitStatus`, `waitFor`, `Deferred` or `TestClock`. Polling is reserved for another process's exit, which nothing signals, and stays bounded.
- Every acquired resource belongs to the test scope. A harness started in one test never leaks into the next.

## Lifetime and runner rules

- Use `it.effect` for controlled Effect time and test services; use `it.live` deliberately when real scheduling is the subject. Native `Date`, Vitest timers, and Effect's clock are not interchangeable.
- Effect 4's `it.effect` scopes each test. **`layer(...)` / `it.layer(...)` share acquired services across their block** despite the separate inner test scopes. Do not move stateful tests to those blocks without an explicit reset/isolation strategy.
- Pair acquisition with cleanup before assertions. Close runtimes, fibers, servers, or child processes before removing their files. Avoid arbitrary sleeps as readiness signals.
- Pure schemas, synchronous atoms, and value utilities do not need test Layers. Preserve registry disposal and mock restoration where those resources are used.

## Verification

Run `vp check` after changes and relevant existing package tests while working. Full verification is `vp run ready`. [Database identity isolation](../../packages/runtime-server/tests/workspace-execution/test-support.test.ts) and [cross-workflow rollback](../../packages/runtime-server/tests/client/archive-and-assignment.test.ts) protect the nontrivial guarantees of this support. The real Screenpipe smoke test remains opt-in; these helpers neither replace it nor change the licensing pin.
