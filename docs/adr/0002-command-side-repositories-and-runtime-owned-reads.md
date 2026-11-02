---
status: accepted
---

# Command workflows, repository ports, and runtime-owned reads

Capability repository ports serve Operations, not caller-facing reads. Runtime query services shape their own UI and API views. This keeps read models independent of the write workflow and its storage contracts.

Operations declare atomic scope through the runtime-agnostic `Transaction` port. Nested Operations join that scope. Adapters supply the required lookup, ownership and rollback guarantees without promising SQL isolation or locking in every runtime. For example, a client that executes Commands serially can preserve exclusive access without database locks.

[ADR-0008](0008-authoritative-capability-operations.md) assigns decisions to Operations rather than repository-forwarding wrappers. [Architecture](../architecture.md#operations) owns the current repository and query rules. `Database` remains a query adapter, not the transaction boundary.
