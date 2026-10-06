# Browser-safe protocol

`@recount/protocol` owns versioned backend RPC payloads, response schemas, recovery-relevant wire errors, and middleware contracts. It imports kernel schemas and stays browser-safe. The [manifest](package.json) defines exported subpaths; [AppRpcs](src/rpc/v1/index.ts) assembles the public groups.

## Follow a request

Start with [ProjectRpcs](src/rpc/v1/project.ts), then [the backend handler](../../apps/backend/src/rpc/project.ts). The wire schema defines what a caller may send. The backend validates any stronger domain values and materializes a Command once; a capability consumes that established intent. The response decoder in [interface atoms](../interface/src/atoms/projects.ts) establishes the client's domain value.

Keep wire compatibility independent of evolving command shapes. Reuse canonical leaf schemas where their semantics agree; keep RPC group internals private unless a caller needs them. Expected wire errors expose recovery-relevant facts rather than infrastructure causes. Trusted actor facts come from server middleware, not the payload. [ADR-0004](../../docs/adr/0004-command-applicability-and-schema-construction-vocabulary.md).

This package is neither a shared command executor nor the desktop recorder's local protocol. [Desktop](../../apps/desktop/README.md) owns local process communication; [interface platform](../interface/src/platform) owns the UI's host capability contract.

## Verification

There is no dedicated protocol test command. The [backend Workspace execution test](../../apps/backend/src/rpc/with-workspace-execution.test.ts) exercises request-scoped execution; [interface RPC tests](../interface/src/atoms/rpc.test.ts) exercise client decoding. Run those relevant package tests and `vp check`; full verification is `vp run ready`.
