---
status: accepted
---

# Commands at every operation; decode at edges, make inside

Every Operation takes one Command, including server-only Operations. One calling convention lets future runtimes execute the same intent and supports one lint rule. Transport payloads and trusted values require different construction paths:

- Decode untrusted payloads and persisted rows with `decodeUnknown`.
- Use `.make` for trusted canonical values. A construction failure is a defect.
- Use `.makeEffect` once to materialize a Command and apply defaults. Decoding a materialized Command requires every field and never resamples defaults.

Server-only handlers validate stronger domain fields before materializing the Command. Brands do not exist at runtime. Pass derived strings through their branded schema constructor before using them as entity input.

[ADR-0012](0012-one-write-path-through-the-command-log.md) owns Sync Command generation and delivery. [ADR-0005](0005-request-scoped-workspace-execution.md) keeps trusted authority outside Commands.
