---
status: accepted
---

# Authoritative capability operations, independent of caller intent

Each capability has one public write interface: its Operations. User actions and derived work materialize the same owner Commands. This prevents internal callers from bypassing authorization, invariants or reference checks through a second write path. Synced writes use the dispatcher, including Sync Commands dispatched by Server-only Commands ([ADR-0012](0012-two-write-lanes-and-idempotent-responses.md)).

Inputs describe a domain action, not generic CRUD or whole entities. Authority and ownership come from the trusted runtime actor, not the input. Operations use narrow repository ports and own atomic writes. Cross-capability writes call the owner's Operation. Lookup ports permit read-only collaboration when the consuming capability owns the decision.

Keep dependencies acyclic. Put bidirectional coordination above the capabilities and let the caller that starts the work own its transaction. Provider IO and server-specific coordination stay in the runtime. [Architecture](../architecture.md#operations) owns the current rules.
