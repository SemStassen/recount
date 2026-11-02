# Architecture decisions

These record the constraints that a change must keep. [Architecture](../architecture.md) describes the current system. Do not change the numbers. When a decision is replaced, keep its ADR, set its status to `superseded by` the ADR that replaces it, and move it to the superseded list, so the reason for the old decision stays readable.

| Decision | Read when changing |
| --- | --- |
| [0002: Command workflows, ports, and reads](0002-command-side-repositories-and-runtime-owned-reads.md) | Repository ports, atomic scope, query services |
| [0004: Commands and schema construction](0004-command-applicability-and-schema-construction-vocabulary.md) | Intent, materialization, defaults, wire mapping, trusted values |
| [0005: Workspace execution per request](0005-request-scoped-workspace-execution.md) | Authority, execution Layers, repository partitioning |
| [0007: Capture ownership and history availability](0007-separate-capture-intent-from-history-availability.md) | Desktop process model, capture lifetime, local data ownership |
| [0008: Authoritative capability operations](0008-authoritative-capability-operations.md) | Write interfaces, cross-capability calls, policy, nested transactions |
| [0009: Credential-independent Project identity](0009-credential-independent-project-identity.md) | Imports, provider source scope, disconnection |
| [0010: Package-owned test support](0010-package-owned-test-support-and-explicit-fidelity.md) | Test helper ownership, actor isolation, fidelity |
| [0012: One write path through the Command Log](0012-one-write-path-through-the-command-log.md) | Client writes, Command tags and IDs, saves across owners, sync, module agnosticism |

## Superseded

| Decision | Superseded by |
| --- | --- |
| [0001: Materialize Commands at the transport boundary](0001-materialize-commands-at-the-transport-boundary.md) | [0004](0004-command-applicability-and-schema-construction-vocabulary.md) |
| [0003: Defer the optimistic runtime](0003-defer-optimistic-runtime-preserve-command-seam.md) | [0012](0012-one-write-path-through-the-command-log.md) |
| [0006: Command Facades own atomic workflow scope](0006-command-facades-own-atomic-workflow-scope.md) | [0008](0008-authoritative-capability-operations.md) |
