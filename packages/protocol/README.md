# Protocol

Versioned, browser-safe RPC payloads, response schemas, wire errors and middleware contracts. [AppRpcs](src/rpc/v1/index.ts) assembles the groups. Follow a request from [ProjectRpcs](src/rpc/v1/project.ts) to [the handler](../../apps/api/src/rpc/project.ts) to [the UI decoder](../app-ui/src/atoms/projects.ts).

The wire schema defines what a caller can send. The handler validates stronger domain values and materializes the Command. Keep wire compatibility independent of Command shapes. Use canonical leaf schemas again where the semantics are the same. Trusted actor facts come from middleware, not from the payload. This package is not the desktop IPC protocol. That protocol is in [desktop](../../apps/desktop/README.md).
