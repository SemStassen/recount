---
status: accepted; supersedes the optimistic-runtime implementation and command-module-construction parts of ADR-0002
---

# Defer the optimistic runtime; preserve the command seam

Recount has no active browser optimistic runtime. The checked-in `@recount/runtime-client` package and its tests are removed rather than retained as an experiment. Current UI and desktop work invoke the authoritative server through protocol adapters and use runtime-owned reads. They do not depend on prediction, local delivery queues, reconciliation, or synchronization behavior.

The absence of a client runtime does not remove the future prediction seam. Capability modules continue to expose direct, stable named Command schemas, deep command Facades, and narrow command-side repository ports. A decoded protocol payload materializes exactly one Command with `Command.makeEffect` before it enters a Facade. The current V1 create-style payloads may omit generated entity IDs; the handler materializes them. The same Command schemas accept client-supplied stable IDs when a future first-party client needs them. Commands contain caller intent only; trusted Workspace scope remains explicit beside the Command and never comes from client authority.

`ProjectCommands` and `TimeTrackingCommands` each expose one construction interface: `layer`. A caller provides the capability repository adapter through that Layer and yields the command Facade from Effect context. A separate public `make` constructor is not exposed. Module contract tests retain in-memory repository adapters as test support, but those adapters are not a current runtime or product interface.

Shared modules do not know about client transport, synchronization, pending queues, delivery retries, durable receipts, or reconciliation. The authoritative server remains responsible for authentication, authorization, transactions, persistence, and side effects. Caller-facing reads remain runtime-owned.

A future optimistic runtime may be designed only after all of these decisions are explicit:

1. the authoritative read and synchronization source;
2. ordered delivery and ambiguous-failure retry behavior;
3. reconciliation behavior for accepted, rejected, and stale Commands;
4. whether a durable queue is deliberately absent or has a defined persistence and recovery model.

At that point, require stable entity IDs in the first-party create payloads and build a new runtime over the existing Command and repository seams. Do not restore the deleted implementation as a starting point.
