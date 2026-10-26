---
status: accepted
---

# Commands only at intent seams; decode at edges, make inside

Create a Command only for these cases:

- Caller intent that crosses a transport boundary.
- Intent that a different runtime will execute.

System-derived work constructs canonical domain values directly. Both call the operations of the owning capability ([ADR-0008](0008-authoritative-capability-operations.md)). Internal callers do not build synthetic Commands.

- Use `decodeUnknown` at untrusted edges, which include payloads and persisted rows.
- Use `.make` for trusted canonical values. A failure is a defect.
- Use `.makeEffect` one time to materialize a Command and apply its defaults. To decode a materialized Command, each field is necessary. Decoding does not sample the defaults again.

Protocol handlers do these steps:

1. Decode the payload.
2. Validate each domain field that is stronger than its wire schema.
3. Materialize the Command.
4. Adapt the Command into operation arguments.

A server-only action can call its operation directly if its decoded input is already canonical and has no defaults. Commands do not carry caller-supplied identity, role or Workspace scope.

While there is no optimistic client, V1 create payloads can omit generated IDs. A future client must supply stable IDs first. A shared Command schema is not the wire contract.

Brands do not exist at runtime. Before you use a derived string as entity input, pass it through the constructor of the branded schema.
