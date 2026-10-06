---
status: accepted
supersedes: ADR-0006
---

# Command workflows, repository ports, and runtime-owned reads

This decision incorporates ADR-0006's atomic-workflow constraint. Its original record remains in Git.

A capability repository port contains only the reads and writes needed by its command workflows. It is implemented by each runtime that executes those workflows.

Caller-facing reads belong to runtime query services. They are shaped for that runtime's UI or API and are not shared domain contracts.

A command Facade owns a shared decision or atomic workflow, including behavior intended for the deferred client executor in [ADR-0003](0003-defer-optimistic-runtime-preserve-command-seam.md). Delete a method that only forwards to its repository; preserve workflows and ports that define the intended runtime seam.

Facades declare atomic scope through the environment-agnostic `Transaction` port: repository reads, decisions, and writes must succeed or fail together. Runtime adapters implement atomicity and rollback; `Database` remains a database-query adapter. This preserves shared execution without implying that every runtime provides SQL isolation or locking.
