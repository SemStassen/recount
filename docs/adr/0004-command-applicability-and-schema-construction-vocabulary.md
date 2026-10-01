---
status: accepted
supersedes: ADR-0001
---

# Commands only at intent seams; decode at edges, make inside

This decision incorporates ADR-0001's transport materialization rules. The earlier file was removed during documentation consolidation; its history remains in Git.

Create a Command only for caller intent at a transport boundary or for a workflow that another runtime will execute. System-derived consequences construct entities directly. Extract a command Facade for a decision or atomic workflow shared by another caller or intended runtime, including the deferred client executor in [ADR-0003](0003-defer-optimistic-runtime-preserve-command-seam.md).

Use `decodeUnknown` at untrusted edges, including payloads and persisted rows. Use `.make` for trusted canonical values; a failure is a defect. Use `.makeEffect` to materialize Commands and apply their defaults.

Protocol handlers decode untrusted payloads, then materialize one capability Command with `Command.makeEffect`. Only that materialized value reaches an operation or command Facade. When a decoded wire value has weaker constraints than the domain, validate the relevant domain field or Patch before materialization.

Command defaults generate or normalize caller intent once. Decoding an already-materialized Command requires every field and must not resample defaults. Commands contain no trusted identity, role, or Workspace scope supplied by the caller.

V1 create payloads may omit generated IDs while there is no first-party optimistic client. A future client must provide stable IDs before prediction or retry support is added. Sharing a Command schema does not make it the versioned wire contract.

Brands do not exist at runtime. Pass derived strings through the branded schema constructor before using them as entity input.
