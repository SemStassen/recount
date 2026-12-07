---
status: accepted
---

# MCP server design

The MCP server is a thin edge in [`src/mcp`](../../packages/runtime-server/src/mcp). It turns an OAuth access token into a `WorkspaceActor` and calls the same Queries and Commands as the apps. It has no permission system of its own.

An agent works through two tools: `search` and `execute`. Code that `execute` runs calls MCP Operations ([glossary](../../CONTEXT.md)): the Queries and Commands that the server offers to agents, listed once in [`mcpOperations`](../../packages/runtime-server/src/mcp/mcp-operations.ts).

## Host

The MCP server runs in its own Worker on its own subdomain, `mcp.recount.dev` ([MCP Worker](../../apps/mcp/src/worker.ts)). The client API serves no MCP route. Better Auth in the core stays the authorization server. Its routes are public through the client API. Reasons:

- **Stable public URL.** A client stores the URL of the server and the resource that its tokens name. A subdomain of its own keeps both when the client API or the core moves or changes its routes.
- **CORS and cookies apart.** Every MCP path takes open CORS without credentials. The client API keeps cookie CORS on its trusted origins, and only its `/.well-known/*` paths are open. No path rule has to choose between the two.
- **Scaling and limits apart.** Agent traffic and `execute` runs scale, fail and use limits apart from the apps. Only the MCP Worker has the Worker Loader and the MCP call rate limit.
- **Least privilege.** The MCP Worker has no auth secret, no encryption key, no mail binding and no file storage.

The MCP Worker is a resource server. It serves [OAuth 2.0 Protected Resource Metadata](https://datatracker.ietf.org/doc/html/rfc9728) for each MCP resource, because the [MCP authorization specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) requires it. It verifies a token with the authorization server's keys, which it fetches from the public JWKS URL of the client API. The client API forwards that request to the core. A Worker can fetch a Custom Domain of another Worker on the same zone, so the MCP Worker needs no service binding for this. The library caches the keys in the isolate, so a request reads no keys from the database. Each stage passes the MCP origin to the core, and the MCP resources (the token audiences) use it.

## Authorization

- Each MCP resource (`/mcp`, `/mcp/readonly`) is a separate OAuth audience. The MCP server accepts only tokens issued for that resource ([token handling](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization#token-handling), [RFC 8707](https://www.rfc-editor.org/rfc/rfc8707.html#section-2)). A resource caps the scopes of every grant, so `/mcp/readonly` acts only with `read`. A separate resource, not a flag, means that a client that connects there cannot get `write`, whatever the user consents to.
- The actor of an MCP request has the `mcp` Surface and an `OauthGrant` authorization with the granted scopes and the token's `client_id` claim ([RFC 9068](https://datatracker.ietf.org/doc/html/rfc9068#section-2.2)). `actorHasPermission` allows a permission only when the live Workspace Role has it and the granted scopes grant it ([ADR-0013](0013-workspace-permissions.md)). Command access and Queries check a permission only through this function, so a new code path cannot forget the role or the grant ([ADR-0013](0013-workspace-permissions.md) lists the rules that read the role alone).
- The edge reads the role and the grant separately. Thus it tells "the role refuses", which is final, from "the grant refuses", which asks the user to grant more.
- The OAuth scope of an MCP Operation comes from its permissions. There is no second list of scopes. The two tools need only `read`, because each MCP Operation inside `execute` checks its own scope.

## Visibility and step-up

- The live role and the resource decide what the client sees. The grant hides nothing, so a client sees what the user can do, and a missing scope leads to a step-up instead of not found. An MCP Operation that the role or the resource refuses is absent from `search`. A call to it fails as not found, which leaks nothing and cannot loop. Every client sees both tools.
- For a tool call from a grant without `read`, the router answers `403 insufficient_scope`, a step-up to `read` ([runtime insufficient scope errors](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization#runtime-insufficient-scope-errors), [RFC 6750](https://datatracker.ietf.org/doc/html/rfc6750#section-3.1)).
- The router reads only the tool name, not the code. So each MCP Operation checks the grant itself and fails with the tool error `insufficient_scope`, whose hint names the scope. An `execute` run checks the grant too, but over HTTP the router answers first.
- Recount has two scopes, and `write` includes `read`. The MCP server must account for this hierarchy when it checks a token ([step-up authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization#step-up-authorization-flow)). If an MCP Operation fails for lack of `write`, no earlier write in that run applied, and a retry after the step-up repeats only reads. Finer scopes break this property, so a change to the scope table must revisit it.

## No deletes

The server offers no delete. A destructive action needs the user's approval for each action. A client asks for approval per tool call, and one `execute` run can make many calls, so code mode cannot give that approval yet.

## Errors

Every failure that a client or code can read is `{ code, message, hint? }`: a tool failure, the error of an MCP Operation, and the error of an `execute` run. [`mcp-tool-errors.ts`](../../packages/runtime-server/src/mcp/mcp-tool-errors.ts) holds every code. An MCP Operation whose domain error the table does not map does not compile. A defect becomes `internal_error` with a fixed message, and the server logs and reports it, as the RPC edge does.

## Idempotency keys

A write takes an optional client `idempotencyKey`. [ADR-0012](0012-two-write-lanes-and-idempotent-responses.md#delivery) owns the rule.

## Code mode

Composition is the benefit: code sums a week of Time Entries or chains a read and a write without sending the data through the model.

- **Declarations.** `search` returns TypeScript declarations of the MCP Operations that the actor sees. The server makes them from the Effect Schemas through JSON Schema with `jsonSchemaToType` of `@cloudflare/codemode`. Effect's own code generator drops field descriptions and fails on custom checks, so the MCP edge uses the vendor function. A hash of all declarations versions them. Recount is pre-release, so a renamed MCP Operation gets no alias.
- **Host binding.** Each call from the code returns to the host, which checks the grant and the rate limit, decodes the input, and runs the MCP Operation in the request's Workspace execution. The isolate gets no token and no network.
- **Outcomes.** A thrown error keeps only its message across the isolate boundary, so an MCP Operation returns its outcome as JSON, and the sandbox turns a failure back into an error that code can catch by `code`. A call that the code does not await raises no unhandled rejection, because the log already holds its outcome. `execute` returns the result and a log of each MCP Operation, so the model can recover after a partial failure.
- **End of a run.** Code can return before an MCP Operation that it did not await finishes. When the code returns or the run stops, the run ends: the host refuses new calls and waits a short time for the ones that started. One that still runs shows as pending, because it can still apply. The host then interrupts it, and the call answers `run_ended`. The first call past the operation limit also ends the run, so a loop that catches the refusal cannot keep the host busy or grow the log.
- **Limits.** [`mcp-execute.ts`](../../packages/runtime-server/src/mcp/mcp-execute.ts) sets the operation limit and the run time. The host passes the run time to the executor, and it also stops its own wait, because a timer inside the isolate cannot stop a loop that never yields. Each run and each MCP Operation counts against one rate limit of the Workspace Member. MCP requires a rate limit on tool calls ([tools security](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#security-considerations)). The limit also bounds how many isolates a member starts.
- **Executor port.** Recount owns the [`CodeExecutor`](../../packages/runtime-server/src/code-executor/code-executor.ts) port. Its input follows the `Executor` interface of `@cloudflare/codemode`, but runtime-server does not depend on that type. Its result is a `CodeRunResult`: `Returned` with the value, or `Threw` with the error message. Each adapter maps its executor's result to it. The MCP Worker adapts `DynamicWorkerExecutor`, with a Worker Loader binding and no outbound network. Tests use a local executor, and another sandbox can replace the Dynamic Worker.

## Consequences

- The package entry of `@cloudflare/codemode` imports `cloudflare:workers`. The MCP edge and the MCP Worker's adapter load it at run time, so a deploy can load the Worker module. Tests replace that module.
- The Worker Loader binding needs the Workers Paid plan.
- The MCP Worker depends on the client API and the core at run time. An isolate without cached keys fetches the JWKS from the public URL of the client API, so it cannot verify a token while either Worker is down.
- The MCP Worker still builds its own MCP server with Hyperdrive and the placement hint, so it holds a database connection but no secret.
- [DPoP](https://datatracker.ietf.org/doc/html/rfc9449) is on: a client that sends a DPoP proof to the token endpoint gets a token bound to its key, and the MCP server then requires a proof with each request. The resource server has no auth instance, so it remembers the proofs that it saw only in the isolate. Another isolate can accept a proof again while the proof is valid (300 seconds). A shared store in the database closes this.
- Workspace execution builds every Operation, so it needs the Mailer, Encryption, FileStorage and API rate limit ports. The MCP server supplies ports that die. Before an MCP Operation uses one of them, the MCP Worker must supply its adapter.
