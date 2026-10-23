# Test support

Use existing checks and tests first. Add coverage for substantial behavior, integrity/security guarantees, or nontrivial regressions—not every UI change or refactor. The root [agent notes](../../AGENTS.md#testing-scope) define the scope policy.

All Recount test-support directories and package subpaths use **`tests`**, not `testing`. Reusable helpers are ordinary `.ts` files; do not import a `*.test.ts` file for its exports. Keep helpers package-local unless there is an actual cross-package consumer, and keep them out of production entry points.

Every test imports its test API from `@effect/vitest`, which re-exports Vitest and adds `it.effect`; lint rejects `vitest` and `vite-plus/test`. The one exception is `vi` in a file that calls `vi.mock`, because Vitest hoists the mock only when `vi` comes from its own entry. Every test file has a top-level `describe`, and table cases use `it.each` (`it.effect.each` for Effect tests), with tuple elements only the title needs left unnamed (`([, reason]) =>`). The lint preset enforces both for plain Vitest tests and knows Effect's test functions.

## Three kinds of support

- **Fixtures** construct valid values or seed a coherent identity/scenario. They do not own a runtime or decide which actor should execute a request.
- **Test services** implement an existing dependency interface, with explicit behavior and optional test-only observations. The implementation under test stays real.
- **Harnesses** compose resources and own their lifetime through an Effect scope. Keep them focused on the collaboration being tested.

Share a helper when repeated setup has the same meaning. Keep unusual relationships, malformed wire payloads, the action under test, and assertions visible in the test. Small one-file helpers can remain local.

## Server: real storage and explicit Workspace authority

- [`@recount/db/tests/harness/pglite`](../../packages/db/tests/harness/pglite.ts) supplies a fresh, migrated PGlite `Database` and the real SQL `Transaction` implementation on each acquisition. A Vitest global setup ([`pglite-setup.ts`](../../packages/db/tests/harness/pglite-setup.ts)), listed in each using package's `vite.config.ts`, migrates once per run and hands workers the files of that migrated data directory. Each acquisition copies them into an in-memory filesystem of its own, so no test migrates, unpacks an archive, or shares a database with another, and the scope closes it.
- [Seeds](../../packages/runtime-server/tests/seed) store the data a test starts from. Each is an Effect over `Database` that builds a domain value through its constructor, writes it (through the repository's row schema where one exists), and returns it: `seedUser`, `seedWorkspace`, `seedWorkspaceMember`, `seedUserWithWorkspaceMembership`, `seedClient`, `seedProject`, `seedActivity`, `seedCompletedTimeEntry`. A Workspace-scoped seed takes the Workspace (a Time Entry takes its seeded member, and so its member's Workspace), so leaving out a parent fails the typecheck. Types do not tie a parent to a Workspace, though: a Client from another Workspace type-checks and is rejected only where the database scopes its foreign keys by Workspace. Every insert lists its columns and `satisfies` the domain or row type plus `workspaceId`, so a missing, misnamed or mistyped field fails the typecheck instead of being dropped. `seedWorkspaceMember({ user, workspace, role })` stores an existing User's membership; `seedUserWithWorkspaceMembership({ workspace, role })` stores a new User with it. Both return the `user`, `member` and the `actor` they act with, and neither picks a role for you. Seeds require parents and roles, which every test depends on, and default the rest to the plain valid state, taking each default from the domain where it has one (a verified User, an active Client, a billable Project with no Client). A test passes only the values it is about, such as `archivedAt` in a test about archived Clients, so whatever a test spells out is what matters to it. Add a seed only when tests need to start from that entity; nothing else changes.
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

Seeds are starting state, not behaviour under test, so they write rows directly instead of calling operations: a test of `archive` should not also depend on `create`, and some starting states (another Workspace's rows, an archived Client) are not reachable through one actor's operations. Seeds run with no actor. A test acting as one person binds the services it uses with `yield* ClientOperations.pipe(asMember(ownerMember))`: operations capture their actor when built, and calling them needs nothing else, so the test body stays flat. A test switching between people wraps each effect instead (`read.pipe(asMember(memberWithEntry))`).

Tests run the production capability graph so they exercise the wiring that ships. A test about a substituted dependency assembles that one graph itself and provides it explicitly, as the invitation rollback test does with a failing repository. To expect, observe or fail mail, provide a `Mailer` before `Effect.provide(RuntimeTestLayer)`, as the invitation tests do; the same goes for `Encryption`. Request-composition tests use only `RuntimeTestLayer` with the real backend wrapper, which binds each request's actor itself; see [the backend example](../../apps/api/tests/rpc/with-workspace-execution.test.ts).

`asMember(member)` is an Effect transformer. Each call builds the actor-bound services into the test's scope, so services bound with it stay usable until the test ends. It preserves extra requirements and reuses the caller's database/transaction services, so several people can act against one acquired database. It is test authority selection, not authentication; use real middleware and transport when those are the subject. For several actors within one acquired environment:

```ts
const asMemberWithEntry = asMember(memberWithEntry);
const asMemberWithoutEntry = asMember(memberWithoutEntry);

yield * read.pipe(asMemberWithEntry);
yield * read.pipe(asMemberWithoutEntry);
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
- Pure schemas, domain entity functions, synchronous atoms, and value utilities do not need test Layers. Test a domain rule beside its file in `packages/domain` (for example [`completed-time-entry.test.ts`](../../packages/domain/src/time-tracking/time-entry/completed-time-entry.test.ts)). Preserve registry disposal and mock restoration where those resources are used.

## Verification

Run `vp check` after changes and relevant existing package tests while working. Full verification is `vp run ready`. [Database identity isolation](../../packages/runtime-server/tests/workspace-execution/test-support.test.ts) and [cross-workflow rollback](../../packages/runtime-server/tests/client/archive-and-assignment.test.ts) protect the nontrivial guarantees of this support. The real Screenpipe smoke test remains opt-in; these helpers neither replace it nor change the licensing pin.
