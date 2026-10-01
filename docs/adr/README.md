# Active architecture decisions

The [architecture guide](../module-and-runtime-architecture.md) describes the current system. These decisions explain constraints and tradeoffs that a change must preserve.

| Decision | Read when changing |
| --- | --- |
| [0002: Command-side repositories and runtime-owned reads](0002-command-side-repositories-and-runtime-owned-reads.md) | Shared command ports versus caller-facing query services |
| [0003: Defer the optimistic runtime; preserve the command seam](0003-defer-optimistic-runtime-preserve-command-seam.md) | Module agnosticism, future client execution, or synchronization |
| [0004: Commands and schema construction](0004-command-applicability-and-schema-construction-vocabulary.md) | Intent, materialization, defaults, wire mapping, or trusted values |
| [0005: Workspace execution per request](0005-request-scoped-workspace-execution.md) | Authority, execution Layers, or repository partitioning |
| [0006: Atomic workflow scope](0006-command-facades-own-atomic-workflow-scope.md) | Command transactions and runtime adapter guarantees |
| [0007: Capture ownership and history availability](0007-separate-capture-intent-from-history-availability.md) | Desktop process lifetime, local ownership, or capture/history separation |

ADR-0004 incorporates and supersedes ADR-0001. Its defaults and future stable-ID requirements are retained there. Keep existing numbers stable; deleted and replaced decisions remain recoverable in Git.
