# Test support

When to add tests: [testing scope](../../AGENTS.md#testing-scope). Where they go: [conventions](../../AGENTS.md#conventions). Why helpers are shaped this way: [ADR-0010](../adr/0010-package-owned-test-support-and-explicit-fidelity.md).

Test-support directories and subpaths are named `tests`. Helpers are ordinary `.ts` files, never exports of a `*.test.ts` file. Tests import from `@effect/vitest` (adds `it.effect`); frontend packages (`app-ui`, `ui`) use plain Vitest from `vite-plus/test`. Every file has a top-level `describe`, and table cases use `it.each` / `it.effect.each`, leaving tuple elements only the title uses unnamed (`([, reason]) =>`). Lint enforces the imports, `describe` and `each`.

Share a helper when repeated setup means the same thing. Keep unusual relationships, malformed payloads, the action under test and assertions visible in the test.

## Server: real storage and explicit Workspace authority

- [`@recount/db/tests/harness/pglite`](../../packages/db/tests/harness/pglite.ts) supplies a fresh, migrated PGlite `Database` and the real SQL `Transaction` implementation on each acquisition. A Vitest global setup ([`pglite-setup.ts`](../../packages/db/tests/harness/pglite-setup.ts)), listed in each using package's `vite.config.ts`, migrates once per run and hands workers the files of that migrated data directory. Each acquisition copies them into an in-memory filesystem of its own, so no test migrates, unpacks an archive, or shares a database with another, and the scope closes it.
- [Seeds](../../packages/runtime-server/seed) store the data a test starts from (and the demo data of [preview deployments](../../packages/deployment/src/preview-seed.ts)): Effects over `Database` that build a domain value through its constructor, write it, and return it. Seeds require parents and roles (a Workspace-scoped seed takes its Workspace; `seedUserWithWorkspaceMembership({ workspace, role })` returns `user`, `member` and `actor`) and default everything else to the domain's plain valid state. A test passes only the values it is about, so whatever it spells out is what matters. Types do not tie a parent to a Workspace: a Client from another Workspace type-checks and is rejected only by the Workspace-scoped foreign keys. Add a seed only when a test needs to start from that entity.
- [`RuntimeTestLayer`](../../packages/runtime-server/tests/harness/runtime.ts) provides fresh, migrated PGlite storage on each provide. Its `Mailer` and `Encryption` die when called, so a test that sends mail or encrypts says so by providing its own before providing the layer. A test expecting one kind of mail spreads the exported `unexpectedMailer` and replaces that one method.
- `asMember(member)` runs an effect through the production `WorkspaceExecutionLayer`, bound to a seeded member's `WorkspaceActor` and `UserActor`. `asUser(user)` does the same with `UserExecutionLayer` for someone acting without Workspace authority, such as an invitation recipient. Tests that provide an actor themselves build it with [`makeUserActor`](../../packages/runtime-server/tests/fixtures/user-actor.ts).

Seed the world, act as one person, and assert:

```ts
it.effect("a member cannot archive another Workspace's Activity", () =>
  Effect.gen(function* () {
    const workspace = yield* seedWorkspace();
    const actingMember = yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "member",
    });
    const otherWorkspaceActivity = yield* seedActivity({
      workspace: yield* seedWorkspace(),
    });

    const activityOperations = yield* ActivityOperations.pipe(
      asMember(actingMember)
    );

    const error = yield* activityOperations
      .archive(otherWorkspaceActivity.id)
      .pipe(Effect.flip);

    expect(error).toStrictEqual(
      new ActivityNotFoundError({ activityId: otherWorkspaceActivity.id })
    );
  }).pipe(Effect.provide(RuntimeTestLayer))
);
```

Several tests sharing a world share a `setup` Effect that seeds it and returns what they refer to; each test runs it inside its own fresh storage. Name seeded values for their role in the test, not with sample names: `workspaceClient` and `otherWorkspaceArchivedClient`, `projectWithClient`, `timerOwner` and `adminMember`, so a reader knows what each is without scrolling to the setup.

Seeds write rows directly, with no actor, instead of calling operations: a test of `archive` should not depend on `create`, and some starting states (another Workspace's rows) are unreachable through one actor. A test acting as one person binds its services once (`yield* ClientOperations.pipe(asMember(ownerMember))`) because operations capture their actor when built; a test switching people wraps each effect (`read.pipe(asMember(memberWithEntry))`). `asMember` reuses the caller's database, so several people act against one database. Replacing `WorkspaceActor` on an already-built operation does not rebind its repositories. See [the ownership tests](../../packages/runtime-server/tests/time-tracking/ownership.test.ts).

A test about a substituted dependency assembles that graph itself, as the invitation rollback test does with a failing repository. Provide a `Mailer` or `Encryption` before `Effect.provide(RuntimeTestLayer)` to expect or fail them. `asMember` selects authority, it does not authenticate: request-composition tests use the real backend wrapper ([example](../../apps/api/tests/rpc/with-workspace-execution.test.ts)).

A Map repository or an identity `Transaction.run` stub proves nothing about Workspace predicates, constraints or rollback; use the real adapters. Pool, locking and deployment behavior need a targeted native PostgreSQL test.

## Desktop: a harness for failure conditions

Desktop tests cover the failures a user would notice: capture running without consent, a crash that leaves Screenpipe capturing, a renderer reaching the main process, history that hangs. A test that only restates the implementation does not earn a place.

Tests that spawn processes run in their own Vitest project, so `vp test run --project unit` stays fast. The harness has four pieces:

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
- Pure schemas, entity functions, synchronous atoms and value utilities need no test Layers; test a domain rule beside its file (for example [`completed-time-entry.test.ts`](../../packages/domain/src/time-tracking/time-entry/completed-time-entry.test.ts)).
