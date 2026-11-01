---
status: superseded by 0012
---

# Defer the optimistic runtime; preserve the command seam

Recount has no client-side optimistic runtime, queue, delivery retry or reconciliation. The server is authoritative.

Capability modules still keep these parts free of the database, HTTP, Electron, provider SDKs and browser state:

- Command schemas
- public operations
- narrow repository ports

Thus the same load-decide-write workflow can run with client adapters later. The planned future executor is sufficient reason to keep the seam. A second runtime in production is not necessary.

The seam does not promise that any adapter can replace SQL. A client adapter must give the same lookup, ownership, atomicity and rollback semantics as the workflow expects. Server authorization stays authoritative.

Before you add a client runtime, decide these items:

1. The authoritative source for reads and synchronization.
2. Ordered delivery, and retries after ambiguous failures.
3. Reconciliation of accepted, rejected and stale Commands.
4. If there is a queue, its persistence and recovery.

These decisions also set stable command IDs and defaults, and how server outcomes change predictions. Until then, use server-backed queries and mutations. A browser query cache or a host capability is not a client command runtime.
