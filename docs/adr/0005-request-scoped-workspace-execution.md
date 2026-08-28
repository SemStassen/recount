---
status: accepted
---

# Bind Workspace execution per request

After authentication and Workspace membership resolution, backend middleware provides a trusted `WorkspaceActor`. Each Workspace request locally provides a fresh Layer containing Workspace-bound repositories, command Facades, and operations.

Repositories close over the verified Workspace partition and retain its database predicate. Commands contain caller intent only; they may consume trusted actor facts when their decision needs them.

Global infrastructure such as database pools, routing, authentication, and serialization remains application-scoped. The request Layer must not recreate it.
