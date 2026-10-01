---
status: accepted
---

# Command-side repositories and runtime-owned reads

A capability repository port contains only the reads and writes needed by its command workflows. It is implemented by each runtime that executes those workflows.

Caller-facing reads belong to runtime query services. They are shaped for that runtime's UI or API and are not shared domain contracts.

A command Facade owns a shared decision or atomic workflow, including behavior intended for the deferred client executor in [ADR-0003](0003-defer-optimistic-runtime-preserve-command-seam.md). Delete a method that only forwards to its repository; preserve workflows and ports that define the intended runtime seam.
