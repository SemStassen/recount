---
status: accepted
---

# Commands at every operation; decode at edges, make inside

Every Operation takes one Command, including server-only Operations. A Workspace Command is a `WorkspaceCommand`; a Command that a User runs outside any Workspace, such as creating one, is a `UserCommand`, which has no access rule and never enters the Command Log. One calling convention lets future runtimes execute the same intent and supports one lint rule. Transport payloads and trusted values require different construction paths:

- Decode untrusted payloads and persisted rows with `decodeUnknown`.
- Use `.make` for trusted canonical values. A construction failure is a defect.
- Use `.makeEffect` once to materialize a Command from values nothing has decoded against its input, such as provider records, and apply defaults. Decoding a materialized Command requires every field and never resamples defaults.
- An RPC handler materializes its Command with `.make({ input: payload })`. The RPC takes its payload from the Command's `input` schema, so the boundary already decoded the same fields and `.make` cannot fail.

Brands do not exist at runtime. Pass derived strings through their branded schema constructor before using them as entity input.

[ADR-0012](0012-one-write-path-through-the-command-log.md) owns Sync Command generation and delivery. [ADR-0005](0005-request-scoped-workspace-execution.md) keeps trusted authority outside Commands.
