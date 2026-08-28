---
status: accepted
---

# Commands only at intent seams; decode at edges, make inside

Create a Command only for caller intent at a transport boundary or for a workflow that another runtime will execute. System-derived consequences construct entities directly. Extract a command Facade only when a decision is shared by another caller or runtime.

Use `decodeUnknown` at untrusted edges, including payloads and persisted rows. Use `.make` for trusted canonical values; a failure is a defect. Use `.makeEffect` to materialize Commands and apply their defaults.

Brands do not exist at runtime. Pass derived strings through the branded schema constructor before using them as entity input.
