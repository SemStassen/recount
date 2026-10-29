---
status: accepted
---

# Command workflows, repository ports, and runtime-owned reads

The repository port of a capability holds only the reads and writes that its operations need. Each runtime that executes those operations implements the port. Caller-facing reads belong to runtime query services. Each query service has the shape that the UI or API of its runtime needs. Query services are not shared domain contracts.

The public operations of a capability own its decisions and atomic workflows ([ADR-0008](0008-authoritative-capability-operations.md)). Delete methods that only forward to a repository.

Operations declare their atomic scope through the runtime-agnostic `Transaction` port. Nested operations join the outer scope. Runtime adapters implement atomicity and rollback. `Database` stays a query adapter. Thus workflows stay shareable, and they do not assume that each runtime has SQL isolation or locking. A port states a guarantee, for example that a repository read holds the entity until the transaction ends. Each adapter chooses the mechanism. A client runtime that runs one Command at a time gives it without locks.
