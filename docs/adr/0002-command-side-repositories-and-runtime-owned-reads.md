---
status: accepted
---

# Command-side repositories and runtime-owned reads

A capability repository port contains only the reads and writes needed by its command workflows. It is implemented by each runtime that executes those workflows.

Caller-facing reads belong to runtime query services. They are shaped for that runtime's UI or API and are not shared domain contracts.

A command Facade exists only for a shared decision. Delete a method that only forwards to its repository.
