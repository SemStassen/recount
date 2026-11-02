---
status: superseded by 0004
---

# Materialize commands at the transport boundary

Protocol handlers decode untrusted payloads, then materialize one capability Command with `Command.makeEffect`. Only that materialized value reaches an operation or command Facade.

Command defaults generate or normalize caller intent once. Decoding an already-materialized Command must require every field and must not resample defaults. Commands do not contain trusted identity, role, or Workspace scope.

V1 create payloads may omit generated IDs while there is no first-party optimistic client. A future client must provide stable IDs before prediction or retry support is added.
