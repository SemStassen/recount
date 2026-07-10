# Chart a Shared Optimistic Architecture

Label: wayfinder:map

## Destination

An implementation-ready architecture blueprint for a Tracked Time tracer slice, from client state through authoritative database persistence, that supports starting and stopping a Timer and basic Time Entry CRUD, defines reusable modular-monolith rules, and leaves no architectural decisions unresolved before implementation.

## Notes

- This is a planning map: resolve decisions and produce the blueprint, but do not implement production code.
- Consult the root [domain glossary](../../CONTEXT.md), `/domain-modeling`, and `/codebase-design` in every decision session. Use the skill matching each ticket type as well.
- TypeScript, Effect, and browser/server targets are fixed. React state tooling, read sync, command transport, persistence, and package boundaries must be selected and justified.
- Treat existing code as evidence, not a constraint. Nothing currently implemented is set in stone.
- V1 assumes normal connectivity with transient failures and an in-memory pending-command queue. A later durable command outbox must survive restarts without requiring event sourcing or a full local replica.
- A future sync engine is read-only. The application owns the authoritative command path.
- Commands have an explicit optimistic or server-only execution policy. Server authorization remains at a server-only policy seam.
- The server must preserve invariants under multiple clients, and retries of one stable command ID must not apply effects twice.
- Rejected optimistic commands reconcile to valid authoritative state and expose a structured explanation.
- Prefer open and self-hostable tooling. Optimize for conventional SaaS scale and architectural simplicity.
- The tracer alone is implementation-ready; older domain modules are not redesigned by this effort.

## Decisions so far

## Not yet specified

- Tool-specific integration, migration, and failure-mode questions that only become nameable after concrete client and server tooling is selected.
- Cross-cutting conflicts that may emerge only when the client and server prototypes are combined.

## Out of scope

- Implementing production code, UI design, deployment, full offline or local-replica behavior, event sourcing, live collaborative sync, and redesigning older domain modules.
