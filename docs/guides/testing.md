# Test support

Use existing checks and tests first. Add coverage for substantial behavior, integrity/security guarantees, or nontrivial regressions—not every UI change or refactor. The root [agent notes](../../AGENTS.md#testing-scope) define the scope policy.

All Recount test-support directories and package subpaths use **`tests`**, not `testing`. Reusable helpers are ordinary `.ts` files; do not import a `*.test.ts` file for its exports. Keep helpers package-local unless there is an actual cross-package consumer, and keep them out of production entry points.

## Three kinds of support

- **Fixtures** construct valid values or seed a coherent identity/scenario. They do not own a runtime or decide which actor should execute a request.
- **Test services** implement an existing dependency interface, with explicit behavior and optional test-only observations. The implementation under test stays real.
- **Harnesses** compose resources and own their lifetime through an Effect scope. Keep them focused on the collaboration being tested.

Share a helper when repeated setup has the same meaning. Keep unusual relationships, malformed wire payloads, the action under test, and assertions visible in the test. Small one-file helpers can remain local.

## Server: real storage and explicit Workspace authority

- [`@recount/db/tests/harness/pglite`](../../packages/db/tests/harness/pglite.ts) supplies a fresh migrated PGlite connection, `Database`, and the real SQL `Transaction` implementation on acquisition. Acquisitions restore an immutable migrated snapshot cached within the module instance, avoiding repeated initialization and migrations without sharing live connections or test writes. The template connection closes before the snapshot becomes available; scope closure releases each test's connection.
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
    Layer.provide(ActivityRepositoryLayer)
  ),
});

it.effect("activity behavior", () =>
  scenario.pipe(harness.as(alice), Effect.provide(harness.layer))
);
```

This shares the **definition**, not a live database between tests. Capability-specific repositories, queries, and operations remain visible rather than hiding all capabilities and provider configuration in one app-wide test layer. Request-composition tests can use the real `WorkspaceExecutionLayer` via the existing backend wrapper and explicitly provide each request's actor; see [the backend example](../../apps/backend/src/rpc/with-workspace-execution.test.ts).

`harness.as(workspaceMember)` is an Effect transformer. It provides the same actor to service construction and the request body, preserves extra requirements, and reuses the caller's database/transaction services. It neither seeds identities nor creates another database. It is test authority selection, not authentication; use real middleware and transport when those are the subject. For several actors within one acquired environment:

```ts
const asAlice = harness.as(alice);
const asBob = harness.as(bob);

yield * read.pipe(asAlice);
yield * read.pipe(asBob);
```

Replacing `WorkspaceActor` on an already-built operation does not rebind the actor captured by its repositories. Do not supply Layers whose actor has already been hard-wired internally. [The ownership tests](../../packages/runtime-server/tests/time-tracking/ownership.test.ts) exercise repeated/concurrent actor switching, Member-filtered lists, and stop/edit/delete authorization with real operations and storage.

Use real adapters for Workspace predicates, persisted constraints, and nested rollback. A Map repository or an identity `Transaction.run` stub does not establish those guarantees. PGlite is real SQL, but PostgreSQL pool, locking, and deployment behavior may require a targeted native PostgreSQL test when those are the subject.

## Desktop: explicit behavior and test-only observations

[`RecorderSpy`](../../apps/desktop/tests/services/recorder.ts) and [`RecorderConnectionSpy`](../../apps/desktop/tests/services/recorder-connection.ts) provide both the ordinary dependency token and a separate call-observation token, backed by the same acquired implementation. They remain distinct: `Recorder` is the recorder capability; `RecorderConnection` is its transport-client interface.

```ts
it.effect("forwards capture enablement", () =>
  Effect.gen(function* () {
    const recorder = yield* Recorder;
    const control = yield* RecorderSpy;

    yield* recorder.setCaptureEnabled(true);

    assert.deepStrictEqual(yield* control.calls, [
      { method: "setCaptureEnabled", enabled: true },
    ]);
  }).pipe(
    Effect.provide(
      RecorderSpy.layer({
        setCaptureEnabled: () => Effect.succeed(expectedStatus),
      })
    )
  )
);
```

- Configure only the operations a scenario expects. Unconfigured operations defect with the service/method name; expected failures use the interface's tagged errors instead.
- Call logs record **execution**, not construction of an Effect. Reads return shallow array snapshots; later calls do not modify earlier snapshots. Treat recorded payloads as immutable.
- Observation state is allocated on layer acquisition. State captured in an override belongs to its caller: construct mutable spies, queues, and controls inside the individual test, not at module load.
- Inject existing `Deferred`, `Queue`, or `TestClock` facilities through overrides when a scenario needs delayed results or scheduling. Do not add a generic mocking DSL.
- [`mainWindowStubLayer`](../../apps/desktop/tests/services/main-window.ts) denies senders by default. Tests explicitly choose trusted IDs and configure window opening when required.
- [`workSuggestionHostStubLayer`](../../apps/desktop/tests/services/work-suggestion-host.ts) supplies the suggestion interface with fail-fast defaults. When testing generation/cancellation behavior itself, keep the real `WorkSuggestionHost` and replace its narrow generation adapter instead.

The [IPC tests](../../apps/desktop/tests/application/ipc.test.ts) retain real registration, caller validation, decoding, and scope cancellation. Recorder lifecycle tests keep the real Recorder and substitute session/preferences; they do not prove lifecycle behavior by replacing Recorder itself.

### Real local RPC

[`acquireRecorderRpcHarness`](../../apps/desktop/tests/harness/recorder-rpc.ts) acquires a scoped temporary directory and a real rediscovering client. Its `startServer()` method returns an Effect acquiring a real authenticated server with ephemeral loopback port/token, returning the decoded descriptor and URL. Supply a Recorder implementation and `recorderRpcDependenciesLayer` for the platform/HTTP dependencies.

The directory/client live in the outer scope. Each server lives in the scope where `startServer` executes. For restart tests, run each server scenario through `Effect.scoped`, then execute the next start using the same client. For ordinary handler tests, the test's scope owns both. See [the rediscovery test](../../apps/desktop/tests/recorder/rpc/server.test.ts) and [handler tests](../../apps/desktop/tests/recorder/rpc/handlers.test.ts). Raw malformed/authentication requests remain in their tests rather than being normalized by the harness.

## Lifetime and runner rules

- Use `it.effect` for controlled Effect time and test services; use `it.live` deliberately when real scheduling is the subject. Native `Date`, Vitest timers, and Effect's clock are not interchangeable.
- Effect 4's `it.effect` scopes each test. **`layer(...)` / `it.layer(...)` share acquired services across their block** despite the separate inner test scopes. Do not move stateful tests to those blocks without an explicit reset/isolation strategy.
- Pair acquisition with cleanup before assertions. Close runtimes, fibers, servers, or child processes before removing their files. Avoid arbitrary sleeps as readiness signals.
- Pure schemas, synchronous atoms, and value utilities do not need test Layers. Preserve registry disposal and mock restoration where those resources are used.

## Verification

Run `vp check` after changes and relevant existing package tests while working. Full verification is `vp run ready`. [Database identity isolation](../../packages/runtime-server/tests/workspace-execution/test-support.test.ts), [cross-workflow rollback](../../packages/runtime-server/tests/client/archive-and-assignment.test.ts), and [test-service contracts](../../apps/desktop/tests/services/recorder.test.ts) protect the nontrivial guarantees of this support. The real Screenpipe smoke test remains opt-in; these helpers neither replace it nor change the licensing pin.
