---
status: accepted
---

# Defer the optimistic runtime; preserve the command seam

Recount has no client-side optimistic runtime, queue, delivery retry or reconciliation; the server is authoritative. Capability modules still keep Command schemas, public operations and narrow repository ports free of database, HTTP, Electron, provider SDKs and browser state, so the same load-decide-write workflow can later run with client adapters. The intended future executor is reason enough to keep the seam; a second shipping runtime is not required.

The seam does not promise that any adapter can replace SQL: a client adapter must meet the workflow's lookup, ownership, atomicity and rollback semantics, and server authorization stays authoritative.

Before adding a client runtime, decide:

1. the authoritative read and synchronization source;
2. ordered delivery and retries after ambiguous failures;
3. reconciliation of accepted, rejected and stale Commands;
4. whether there is a queue, and if so its persistence and recovery.

These also settle stable command IDs and defaults, and how server outcomes affect predictions. Until then, use server-backed queries and mutations. A browser query cache or a host capability is not a client command runtime.
