---
status: accepted
---

# Commands at every operation; decode at edges, make inside

Every Command Operation receives its Command as payload. A Sync Operation takes only that payload. A Server-only Operation's `prepare` takes the payload; its `apply` takes the payload and context for prepared data and nested dispatch. A step that runs only inside another Command's Operation, such as writing an external link, is not a Command, because no surface sends it. A Command is a `WorkspaceCommand`. A write that a User makes outside any Workspace, such as creating one, is a plain RPC, not a Command ([ADR-0012](0012-two-write-lanes-and-idempotent-responses.md)). One calling convention lets future runtimes execute the same intent, and the tag-keyed Operations types hold it. Transport payloads and trusted values require different construction paths:

- Decode untrusted payloads and persisted rows with `decodeUnknown`.
- Use `.make` for trusted canonical values. A construction failure is a defect.
- Use `.makeEffect` once to materialize a Command from values nothing has decoded against its fields, such as provider records, and apply defaults. Decoding a materialized Command requires every field and never resamples defaults.
- Whoever causes a Command makes it with `.make`, so its defaults (generated ids and times) run once, where it is made. An RPC carries the whole Command as its payload; the server decodes it and passes it to the Operation, and never makes it again (`recount/command-conventions`). A value the server decides is not in the Command: the Operation reads it, or returns it as the result.

Brands do not exist at runtime. Pass derived strings through their branded schema constructor before using them as entity input.

[ADR-0012](0012-two-write-lanes-and-idempotent-responses.md) owns Sync Command generation and delivery. [ADR-0005](0005-request-scoped-workspace-execution.md) keeps trusted authority outside Commands.
