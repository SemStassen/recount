---
status: accepted
---

# Commands only at intent seams; decode at edges, make inside

Create a Command only for caller intent crossing a transport boundary, or intent another runtime will execute. System-derived work constructs canonical domain values directly. Both call the owning capability's operations ([ADR-0008](0008-authoritative-capability-operations.md)); internal callers never build synthetic Commands.

- `decodeUnknown` at untrusted edges, including payloads and persisted rows.
- `.make` for trusted canonical values; a failure is a defect.
- `.makeEffect` to materialize a Command and apply its defaults, once. Decoding a materialized Command requires every field and never resamples defaults.

Protocol handlers decode the payload, validate any domain field stronger than its wire schema, materialize the Command, and adapt it into operation arguments. A server-only action whose decoded input is already canonical and has no defaults may call its operation directly. Commands never carry caller-supplied identity, role or Workspace scope.

V1 create payloads may omit generated IDs while there is no optimistic client; a future client must supply stable IDs first. Sharing a Command schema does not make it the wire contract.

Brands do not exist at runtime: pass derived strings through the branded schema's constructor before using them as entity input.
