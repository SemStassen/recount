# Notification integration evidence

Investigated 2026-10-15 against Alchemy `2.0.0-beta.83`, Effect `4.0.4`, and workerd `1.20261002.1`. Retain these findings when revisiting submission retries or upgrading the Worker binding. This is dated evidence, not implementation policy. Production entitlement, deliverability, and deployment behavior were not tested.

Current setup and limitations belong in [deployment](../guides/deployment.md#email-sending), [local development](../guides/development.md), and [workspace access](../guides/workspace-access.md#delivery-and-concurrency-limits).

## Provider acceptance and retries

Cloudflare's inspected Workers and REST send references document no idempotency key. This is absence of a documented guarantee, not proof of implementation behavior. A timeout can leave acceptance unknown; a retry can submit duplicate mail. A custom `Message-ID` is not documented deduplication. [Workers API](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/), [REST API](https://developers.cloudflare.com/email-service/api/send-emails/rest-api/).

Cloudflare retries downstream soft bounces, not hard bounces; suppressed recipients can be rejected at submission. Recipient-server acceptance does not prove inbox placement. These SMTP retries are separate from application submission retries. [Email lifecycle](https://developers.cloudflare.com/email-service/concepts/email-lifecycle/).

If automatic recovery becomes a requirement, choose its guarantee before adding infrastructure. `waitUntil` is bounded invocation lifetime; Queues provide at-least-once delivery but cannot atomically publish alongside a PostgreSQL commit. An outbox can close that commit/publication gap, while external email still needs duplicate-safe handling. No such recovery mechanism is currently implemented. [Workers context](https://developers.cloudflare.com/workers/runtime-apis/context/), [Queue delivery guarantees](https://developers.cloudflare.com/queues/reference/delivery-guarantees/).

## Pinned Alchemy binding findings

The installed [`makeRpcStub`](https://github.com/alchemy-run/alchemy/blob/b489b10f52753677d9905528d721787845166cf2/packages/alchemy/src/Cloudflare/Workers/Rpc.ts#L35-L69) asserts the declared shape while converting rejected calls into typed `RpcCallError`. The [`WorkerBridge`](https://github.com/alchemy-run/alchemy/blob/b489b10f52753677d9905528d721787845166cf2/packages/alchemy/src/Cloudflare/Workers/WorkerBridge.ts#L445-L467) throws remote defects. Thus a declared `Effect<void, never>` can still fail in the caller's typed channel. The [backend adapter](../../apps/api/src/adapters/mailer.via-worker.ts) normalizes each method with `Effect.orDie`; normalizing only Layer construction would not cover later calls.

A disposable experiment connected two native `WorkerEntrypoint` services through workerd, using the pinned Alchemy RPC codec and the actual backend adapter:

| Remote outcome | Caller observation |
| --- | --- |
| Success with object input/output | Values round-tripped |
| Typed failure | Typed failure; `orDie` converted it to a defect |
| Defect, interruption, or missing method | Typed `RpcCallError`; `orDie` converted it to a defect |
| Caller fiber interrupted during a slow remote call | Remote work still completed while the request remained alive |

This supports preserving per-method normalization and treating interruption as an unknown submission outcome. It does not establish production cancellation behavior or full generated-entrypoint correctness. To repeat after an Alchemy upgrade, connect two local services, exercise these outcomes through `makeRpcStub`/`handleRpcExit`, then compare raw results with the backend adapter. No temporary probe files are required by the application.

Compiler probes also found that binding-derived types did not add transport errors or reliably erase remote Effect requirements; a broad Worker shape allowed nonexistent method property access. The narrow [shared Mailer contract](../../packages/notifications-shared/src/mailer.ts) avoids exposing those details. Recheck these findings against the installed version before simplifying the adapter or deriving the application interface from a Worker.
