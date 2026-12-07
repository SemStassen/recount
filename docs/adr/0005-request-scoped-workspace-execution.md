---
status: accepted
---

# Bind Workspace execution per request

Middleware first authenticates the request and resolves the Workspace Member. Then it provides a trusted `WorkspaceActor`. Each Workspace request provides a fresh Layer of Workspace-bound repositories and operations (`workspaceExecutionLayer`), which requires only `WorkspaceActor` (never `UserActor`) so sessions, API keys, MCP and webhooks share one execution root. Repositories close over the verified Workspace and keep its database predicate. Commands carry only caller intent.

Stateless capability services (such as external provider clients and `ImportReader`), pools, routing, authentication and serialization live outside the request Layer and are built once per Worker invocation.

A Workspace Operation never reads the session. `WorkspaceActor` says who acts. When an Operation needs a fact about that person, such as the inviter's name in an invitation mail or the sender of a support message, it reads the acting Workspace Member's User through `WorkspaceMemberLookupRepository.findUser` when it needs the fact. So an actor without a browser session, such as an API key that acts for a member, runs the same Operations. An active Workspace Member always has a User, so a missing User is a defect.
