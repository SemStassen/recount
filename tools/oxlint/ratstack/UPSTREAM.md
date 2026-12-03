# Rat Stack provenance

Source: [joelhooks/rat-stack](https://github.com/joelhooks/rat-stack) at commit `a588a0221c84c4c6762c809387418beabd7c4e42` (`scripts/oxlint-plugin-patterns.ts`, MIT).

Vendored Effect runtime, Worker and Alchemy rules (`tools/oxlint/ratstack/index.ts`):

- `acquire-release-constructs-in-acquire-body`: requires building acquired handles inside the `Effect.acquireRelease` acquire Effect; allows block-bodied `Effect.sync` thunks that execute side-effect statements while saving prior state to restore.
- `no-shared-pending-cache`: rejects `Effect.cached*` at module, `Layer` or `Context.Service` initialization scope where pending work would be shared across requests; treats `Effect.fn` and `Effect.fnUntraced` bodies as per-invocation functions.
- `no-sleep-in-loop`: rejects `yield* Effect.sleep(...)` inside loops, directing callers to `Effect.retry` or `Effect.repeat` with a `Schedule`.
- `retain-needs-stage-policy`: requires a stage policy argument on `RemovalPolicy.retain()`, recognizing `Alchemy.RemovalPolicy.retain()`, `RemovalPolicy.retain()` and direct `retain()` imports.
- `shared-waiters`: rejects module-scoped or non-`DurableObject` class-field construction of `Deferred`, `Cache`, `Ref`, `Semaphore`, `Queue`, `Latch`, `PubSub`, `PartitionedSemaphore` and `TxSemaphore` outside `Layer.effect` / `Layer.effectDiscard`.

Omitted upstream rules:

- `no-module-level-mutable-state`, `directive-reason`, `no-manual-effect-runtime-in-tests`, and import/boundary checks already have repository-owned equivalents in `tools/oxlint/recount/`.
- Project-specific rules (`contract-binding-matches-name`, `watch-effect-actors`, `learn-snippet-idiom`, `audited-content-regex`, `flag-removal-date`, `no-hand-rolled-hex`) target APIs this repository does not use.
