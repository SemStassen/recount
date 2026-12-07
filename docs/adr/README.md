# Architecture decisions

These records explain consequential choices and their reasons. [Architecture](../architecture.md) describes the current system.

Add an ADR only when a decision is costly to reverse, surprising without context, and based on a real trade-off. State the context, choice, reason and non-obvious consequences. Link current APIs, procedures and implementation details instead of copying them. Keep proposed work visibly separate from accepted constraints.

Do not reuse numbers. When a decision is replaced, delete its record. Git history keeps the old reason.

| Decision | Read when changing |
| --- | --- |
| [0002: Command workflows, ports, and reads](0002-command-side-repositories-and-runtime-owned-reads.md) | Repository ports, atomic scope, query services |
| [0004: Commands and schema construction](0004-command-applicability-and-schema-construction-vocabulary.md) | Intent, materialization, defaults, trusted values |
| [0005: Workspace execution per request](0005-request-scoped-workspace-execution.md) | Authority, execution Layers, repository partitioning |
| [0007: Capture ownership and history availability](0007-separate-capture-intent-from-history-availability.md) | Desktop process model, capture lifetime, local data ownership |
| [0008: Authoritative capability operations](0008-authoritative-capability-operations.md) | Write interfaces, cross-capability calls, policy, transaction boundary |
| [0009: Credential-independent Project identity](0009-credential-independent-project-identity.md) | Imports, External Scope, disconnection |
| [0010: Package-owned test support](0010-package-owned-test-support-and-explicit-fidelity.md) | Test helper ownership, actor isolation, fidelity |
| [0012: Two write lanes and idempotent responses](0012-two-write-lanes-and-idempotent-responses.md) | Sync Commands vs Server-only Commands, per-request idempotency keys, idempotent responses, saves across owners, split RPC groups |
| [0013: Workspace Permissions](0013-workspace-permissions.md) | Roles, what each role may do, hiding UI by role |
| [0014: Invariants live on values](0014-invariants-live-on-values.md) | Field checks, value objects, typed refusals, row codecs, Struct over Class |
| [0015: MCP server design](0015-mcp-server-design.md) | MCP tools, operations, scopes and step-up, code mode, the code executor, the MCP host and its token checks |
