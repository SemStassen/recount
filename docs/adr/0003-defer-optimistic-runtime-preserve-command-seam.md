---
status: accepted
---

# Defer the optimistic runtime; preserve the command seam

Recount has no browser optimistic runtime, local queue, delivery retry, or reconciliation flow. The server is authoritative.

Capability modules retain stable Command schemas, command Facades, and narrow command-side repository ports. These support module tests and preserve a future prediction seam without implementing client behavior.

Design all of the following before adding a client runtime:

1. the authoritative read and synchronization source;
2. ordered delivery and ambiguous-failure retries;
3. reconciliation of accepted, rejected, and stale Commands;
4. whether a queue is absent or has defined persistence and recovery.
