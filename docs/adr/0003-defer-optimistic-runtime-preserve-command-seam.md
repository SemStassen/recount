---
status: accepted
---

# Defer the optimistic runtime; preserve the command seam

Recount has no browser optimistic runtime, local queue, delivery retry, or reconciliation flow. The server is authoritative.

Capability modules retain stable Command schemas, authoritative public operations, and narrow command-side repository ports. Legacy capabilities still use command Facades; [ADR-0008](0008-authoritative-capability-operations.md) defines the operation interface being adopted. These support module tests and preserve a future prediction seam without implementing client behavior.

The intended seam allows the same runtime-agnostic load-decide-write workflow to run with server adapters today and client adapters later. Keep database, HTTP, Electron, provider SDKs, and browser state out of capability modules. Runtimes supply repository and Transaction implementations through Effect Layers. Shared workflows may be retained for this intended future executor; an already-shipping second runtime is not a prerequisite.

This is an architectural direction, not a compatibility promise that any client adapter can simply replace SQL. Its lookup, ownership, atomicity, and rollback semantics must satisfy the workflow it executes. Server authorization remains authoritative. Caller-facing query services remain runtime-owned; command ports are not a shared read model.

Design all of the following before adding a client runtime:

1. the authoritative read and synchronization source;
2. ordered delivery and ambiguous-failure retries;
3. reconciliation of accepted, rejected, and stale Commands;
4. whether a queue is absent or has defined persistence and recovery.

Those choices must also establish stable command IDs/defaults, client adapter semantics, and how server authorization and transaction outcomes affect prediction. Until then, use server-backed queries and mutations. A browser query cache, a host capability supplied to shared UI, or the experimental sync proxy does not constitute a client command runtime.
