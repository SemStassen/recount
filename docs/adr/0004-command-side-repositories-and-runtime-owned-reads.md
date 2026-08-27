---
status: accepted
---

# Command-side repositories and runtime-owned reads

Capability modules expose exactly one repository port: the command-side `Repository`, holding writes plus the transactional decision reads that the Facade's load-decide-write workflows require. The Facade is its intended sole consumer; per-runtime adapters implement it — Drizzle in runtime-server for authoritative execution, an in-memory adapter inside a future optimistic client for local prediction. This narrows what came before: caller-facing read methods such as `findByIdForUser` and `listForUser` no longer sit on capability repository ports, because they serve no shared decision.

Caller-facing reads are runtime-owned concerns rather than shared contracts. Runtime-server hosts query services shaped for API needs — membership resolution, listing, browse, search, reporting — against its database; a client runtime will host its own UI-shaped queries over its local replica. No shared read contract exists between them because nothing requires the two to agree: prediction must match authoritative execution, which binds commands, not queries. A read whose only job is deciding where a request is allowed (`findByIdForUser` during workspace resolution) belongs to whichever runtime performs that resolution.

Facades exist for decisions. A facade method whose body only forwards to a repository method is ceremony that readers must unwrap to find nothing; it gets deleted, and callers use the appropriate seam directly. Cross-capability orchestration stays above facades in runtime operation layers. The standing test has two parts: a facade method dies when its body is only `repo.x(args)` **and** the accepted architecture gives it one runtime caller; it survives when current server execution and the preserved future optimistic-client seam must execute the identical decision through different repository adapters. `ProjectCommands` and `TimeTrackingCommands` survive because the planned client runtime predicts through those workflows, even while production client adoption is deferred. The deleted `WorkspaceCommands` and `WorkspaceMemberCommands` have only server decisions, so their construction-plus-insert behavior lives inline in `WorkspaceOperations`; their Facades return only when another runtime must share those decisions.

The split makes wrong-direction calls type errors instead of review catches: read-side consumers never see write methods, so an operation cannot accidentally insert through a query seam, and the friction of reaching for a pre-check read pushes callers toward invoking commands and handling named errors — keeping each decision in one place. Contract testing splits naturally along the same line: command-side port laws (conflict mapping, decision-read locking) versus runtime query filtering and joins.

## Implementation note

Enforcement of the command-side repository import topology through lint rules is deferred. Until a concrete misuse pattern justifies that maintenance cost, narrow repository/query interfaces and code review are the safeguards. Reconsider an import restriction when a caller bypasses a command Facade or a runtime query service in practice.
