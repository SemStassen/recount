---
status: accepted
---

# Command workflows, repository ports, and runtime-owned reads

A capability's repository port holds only the reads and writes its operations need, and each runtime that executes those operations implements it. Caller-facing reads belong to runtime query services shaped for that runtime's UI or API; they are not shared domain contracts.

A capability's public operations own its decisions and atomic workflows ([ADR-0008](0008-authoritative-capability-operations.md)). Delete methods that only forward to a repository.

Operations declare atomic scope through the runtime-agnostic `Transaction` port, and nested operations join the outer scope. Runtime adapters implement atomicity and rollback; `Database` stays a query adapter. This keeps workflows shareable without assuming every runtime has SQL isolation or locking.
