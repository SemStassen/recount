# Active architecture decisions

The [architecture guide](../module-and-runtime-architecture.md) describes the current system. These decisions explain constraints and tradeoffs that a change must preserve.

| Decision | Read when changing |
| --- | --- |
| [0002: Command workflows, ports, and reads](0002-command-side-repositories-and-runtime-owned-reads.md) | Shared workflows, command-side repositories, atomic scope, or caller-facing query services |
| [0003: Defer the optimistic runtime; preserve the command seam](0003-defer-optimistic-runtime-preserve-command-seam.md) | Module agnosticism, future client execution, or synchronization |
| [0004: Commands and schema construction](0004-command-applicability-and-schema-construction-vocabulary.md) | Intent, materialization, defaults, wire mapping, or trusted values |
| [0005: Workspace execution per request](0005-request-scoped-workspace-execution.md) | Authority, execution Layers, or repository partitioning |
| [0007: Capture ownership and history availability](0007-separate-capture-intent-from-history-availability.md) | Desktop process lifetime, local ownership, or capture/history separation |

ADR-0004 incorporates ADR-0001's materialization, defaults, and future stable-ID requirements. ADR-0002 incorporates ADR-0006's atomic-workflow scope. Keep existing numbers stable; replaced decisions remain recoverable in Git. The remaining records answer distinct questions: workflow ownership, future execution, intent construction, Workspace authority, and capture ownership.
