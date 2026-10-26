---
status: accepted
---

# Bind Workspace execution per request

Middleware first authenticates the request and resolves the membership. Then it provides a trusted `WorkspaceActor`. Each Workspace request provides a fresh Layer of Workspace-bound repositories and operations. Repositories close over the verified Workspace and keep its database predicate. Commands carry only caller intent.

The request Layer owns no pools, routing, authentication or serialization. It gets them from the enclosing Worker invocation. The invocation acquires them for each event, because connections cannot be used again in a different invocation.
