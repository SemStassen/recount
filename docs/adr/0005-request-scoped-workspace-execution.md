---
status: accepted
---

# Bind Workspace execution per request

After authentication and membership resolution, middleware provides a trusted `WorkspaceActor`, and each Workspace request provides a fresh Layer of Workspace-bound repositories and operations. Repositories close over the verified Workspace and keep its database predicate. Commands carry caller intent only.

The request Layer owns no pools, routing, authentication or serialization; it receives them from the enclosing Worker invocation, which acquires them per event because connections cannot be reused across invocations.
