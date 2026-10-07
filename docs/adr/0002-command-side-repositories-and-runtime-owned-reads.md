---
status: accepted
supersedes: ADR-0006
---

# Command workflows, repository ports, and runtime-owned reads

This decision incorporates ADR-0006's atomic-workflow constraint. Its original record remains in Git.

A capability repository port contains only the reads and writes needed by its write operations. It is implemented by each runtime that executes those operations.

Caller-facing reads belong to runtime query services. They are shaped for that runtime's UI or API and are not shared domain contracts.

A capability's public operation interface owns shared decisions and atomic workflows, including behavior intended for the deferred client executor in [ADR-0003](0003-defer-optimistic-runtime-preserve-command-seam.md). [ADR-0008](0008-authoritative-capability-operations.md) refines the original command-Facade interface so other capabilities can invoke that behavior without synthetic Commands. Delete methods that only forward to repositories; preserve operations and ports that own policy or atomic scope.

Operations declare atomic scope through the environment-agnostic `Transaction` port: repository reads, decisions, and writes must succeed or fail together. Nested operations participate in the outer atomic scope. Runtime adapters implement atomicity and rollback; `Database` remains a database-query adapter. This preserves shared execution without implying that every runtime provides SQL isolation or locking.
