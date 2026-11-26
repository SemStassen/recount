---
status: accepted
---

# Bind Workspace execution per request

Middleware first authenticates the request and resolves the membership. Then it provides a trusted `WorkspaceActor`. Each Workspace request provides a fresh Layer of Workspace-bound repositories and operations (`workspaceExecutionLayer`), which requires only `WorkspaceActor` (never `UserActor`) so sessions, API keys, MCP and webhooks share one execution root. Repositories close over the verified Workspace and keep its database predicate. Commands carry only caller intent.

Stateless capability services (such as external provider clients and `ImportReader`), pools, routing, authentication and serialization live outside the request Layer and are built once per Worker invocation. Only human-user Workspace workflows that send mail as a named person (`SupportOperations`, `WorkspaceInvitationManagementOperations`) use `workspaceUserExecutionLayer`, which adds `UserActor`.
