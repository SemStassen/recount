---
status: accepted
---

# Commands at every operation; decode at edges, make inside

Each operation takes one Command ([ADR-0008](0008-authoritative-capability-operations.md)). Caller intent and system-derived work both materialize the Command of the operation that they call. Thus a future runtime can execute the same Commands. Server-only operations (invitations, imports) never run on a client. They take a Command too, so that each operation has one shape and one lint rule checks it.

- Use `decodeUnknown` at untrusted edges, which include payloads and persisted rows.
- Use `.make` for trusted canonical values. A failure is a defect.
- Use `.makeEffect` one time to materialize a Command and apply its defaults. To decode a materialized Command, each field is necessary. Decoding does not sample the defaults again.

Protocol handlers do these steps:

1. Decode the payload.
2. Validate each domain field that is stronger than its wire schema.
3. Materialize the Command.
4. Call the operation with the Command.

Commands do not carry caller-supplied identity, role or Workspace scope.

While there is no optimistic client, V1 create payloads can omit generated IDs. A future client must supply stable IDs first. A shared Command schema is not the wire contract.

Brands do not exist at runtime. Before you use a derived string as entity input, pass it through the constructor of the branded schema.
