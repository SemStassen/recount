---
status: accepted
---

# Bind Workspace execution per request

After authentication and Workspace membership resolution, backend middleware provides a trusted `WorkspaceActor`. Each Workspace request locally provides a fresh Layer containing Workspace-bound repositories and operations.

Repositories close over the verified Workspace partition and retain its database predicate. Commands contain caller intent only; they may consume trusted actor facts when their decision needs them.

The Workspace request Layer does not own database pools, routing, authentication, or serialization. The persistent Bun server acquires this infrastructure at application scope. The Cloudflare Worker instead acquires its HTTP application and captured infrastructure inside each event scope, because disposable connections cannot be reused across Worker invocations. Workspace execution still receives the enclosing invocation's infrastructure rather than creating its own pools.
