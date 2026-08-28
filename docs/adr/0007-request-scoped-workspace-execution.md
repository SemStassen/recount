---
status: accepted; supersedes the explicit Workspace-scope propagation rules in ADR-0002 and ADR-0005
---

# Bind workspace execution services per request

Workspace-owned server execution binds trusted Workspace facts once, after session authentication and Workspace membership resolution. The backend Workspace middleware resolves the protocol-only `WorkspaceContext`; a following execution middleware derives the browser-safe kernel `WorkspaceActor` and locally provides a fresh workspace request Layer around the RPC handler.

That request Layer contains Workspace-bound repository adapters, the command Facades that capture them, and their runtime operations. Repositories close over the verified Workspace partition and retain explicit `workspace_id` predicates in SQL. Commands receive caller-intent Commands only and consume `WorkspaceActor` where their shared decision needs actor identity. Operations consume `WorkspaceActor` for static authorization when that authorization is in scope.

`Database`, its connection pool, authentication, authorization, context resolution, serialization, routing, and RPC handler definitions remain application-scoped. A request Layer receives already-live infrastructure services; it must not recreate pools or other global resources. The execution middleware provides its Layer with `Effect.provide(..., { local: true })` so actor-bound services cannot be memoized or reused by another request.

The protocol declares the execution middleware's `WorkspaceContext` requirement and `WorkspaceActor` provision. Its implementation remains server-specific. A future client runtime may provide `WorkspaceActor` to shared command Facades, but never grants server authority or shares the server's request Layer abstraction.

The request graph initially covers Project and Time Tracking. Session-only Workspace operations remain application-scoped. `WorkspaceContext` remains at the middleware boundary until no remaining backend concern needs the richer resolved request snapshot.

This decision does not introduce generic tenant-policy infrastructure, per-request database connections, client synchronization, or a generic cross-runtime request Layer. Those concerns require separate evidence and design.
