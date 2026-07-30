# RPC and HTTP Error Seams in OpenCode, Hazel, and Executor

## Scope and verdict

This note inspects the primary source of the three repositories configured in `opencode.jsonc`, at:

- [`anomalyco/opencode@3cbeef2` on `beta`](https://github.com/anomalyco/opencode/tree/3cbeef22b0baaa639ae1fe24c796f0a9acd76405)
- [`HazelChat/hazel@f033d60`](https://github.com/HazelChat/hazel/tree/f033d6058021f0cac6a4e461c902122eab32ed91)
- [`UsefulSoftwareCo/executor@a7c4689`](https://github.com/UsefulSoftwareCo/executor/tree/a7c468944837cfe097f03f69d612bde31903f284)

They do not converge on using Effect's built-in `HttpApiError` classes:

- **OpenCode is mixed.** Its newer protocol module defines custom wire errors with `httpApiStatus` annotations, while its older/experimental instance HTTP interface frequently uses built-in `HttpApiError` values for generic failures.
- **Hazel defines custom errors.** It annotates those schemas with HTTP statuses and reuses them in both HTTP and RPC declarations.
- **Executor defines custom errors.** Even though it uses Effect HttpApi extensively, it defines provider-neutral and capability-specific errors with `httpApiStatus` annotations. It reserves explicit response construction for router middleware that sits outside the typed HttpApi response machinery.

The strongest shared lesson for Recount is therefore not “use `HttpApiError` everywhere.” It is:

1. Keep meaningful failures as custom schemas.
2. Attach HTTP status metadata when the same schema intentionally participates in an HTTP interface.
3. Translate or render at the transport adapter when middleware runs outside typed HttpApi handling.
4. Keep credential extraction and trusted identity or Workspace resolution as distinct responsibilities, even when one request middleware composes them.

For Recount's current RPC-only interface, custom `AuthenticationRequiredError`, `WorkspaceAccessDeniedError`, and `UnexpectedError` preserve a clearer interface than `HttpApiError.Unauthorized`, `Forbidden`, or `InternalServerError`. Adding `httpApiStatus` annotations later would not by itself move the seam: the schemas remain custom and can still be translated differently by RPC, CLI, or bot adapters.

## Comparison

| Project | Error vocabulary | HTTP status behavior | Authentication and scope placement |
| --- | --- | --- | --- |
| OpenCode | Mixed: custom protocol errors plus built-in `HttpApiError` in the older instance HTTP interface | Custom errors carry `httpApiStatus`; built-ins carry their predefined status | Client-safe middleware tags live in `packages/protocol`; live adapters and location resolvers live in `packages/server`. The older workspace-routing middleware combines selector extraction, workspace lookup, local context provision, and remote proxying. |
| Hazel | Custom shared errors | Custom schemas carry `httpApiStatus`; the same schemas are also declared in RPC error channels | Client-safe middleware declarations live in `packages/domain`; the live authentication adapter, session manager, and `OrgResolver` live in `apps/backend`. Authentication provides `CurrentUser`; organization membership and scope checks remain a separate resolver module. |
| Executor | Custom provider-neutral and capability-specific errors | Typed HttpApi errors carry `httpApiStatus`; router middleware renders explicit 401/403/503 responses when it sits outside typed HttpApi handling | A shared `IdentityProvider` interface and `AuthContext` live in the server-facing core package. WorkOS and Better Auth are two real adapters. Host-specific organization selection and membership verification remain in the cloud adapter. |

## OpenCode

### Error model

OpenCode currently contains two generations of its HTTP interface.

The newer `packages/protocol` module defines custom `Schema.TaggedErrorClass` errors such as `InvalidRequestError`, `UnauthorizedError`, `UnknownError`, and `ForbiddenError`, each annotated with a concrete `httpApiStatus`. The protocol's `Authorization` middleware declares the custom `UnauthorizedError`; the live server adapter raises it after reading Basic credentials. See [`packages/protocol/src/errors.ts`](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/protocol/src/errors.ts#L1-L104), the [client-safe middleware declaration](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/protocol/src/middleware/authorization.ts#L1-L7), and the [live authorization adapter](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/server/src/middleware/authorization.ts#L1-L61).

The older/experimental instance HTTP interface frequently declares built-in `HttpApiError.BadRequest`, `InternalServerError`, `Forbidden`, and `NotFound` directly beside custom capability errors. Its authorization middleware uses `HttpApiError.UnauthorizedNoContent` in the middleware interface and fails with `HttpApiError.Unauthorized`. See the [Session group error declarations](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/opencode/src/server/routes/instance/httpapi/groups/session.ts#L111-L161), [later Session failures](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/opencode/src/server/routes/instance/httpapi/groups/session.ts#L270-L308), and the [older authorization middleware](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/opencode/src/server/routes/instance/httpapi/middleware/authorization.ts#L15-L54).

This is evidence for a selective rule:

- A generic malformed HTTP request can reasonably use a built-in.
- A failure with stable caller meaning benefits from a custom schema.
- OpenCode's newer protocol direction favors custom errors even for generic status categories, presumably because the generated client then receives stable names and fields.

### Authentication and Workspace context

The newer structure places middleware **interfaces** in `packages/protocol`, while `packages/server` supplies the adapters. The protocol module accepts middleware keys as parameters, so it owns placement without importing server implementation details. See [`packages/protocol/src/api.ts`](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/protocol/src/api.ts#L20-L61) and [`packages/server/src/api.ts`](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/server/src/api.ts#L1-L8).

Its `LocationMiddleware` reads `location[workspace]` or `x-opencode-workspace`, constructs a location reference, and provides the corresponding location layer from `LocationServiceMap`. Its `SessionLocationMiddleware` instead reads a session ID from the route, loads the session's directory and Workspace ID, and provides the same location layer. See the [location middleware](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/server/src/location.ts#L9-L60) and [session-location middleware](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/server/src/middleware/session-location.ts#L15-L60).

The older `WorkspaceRoutingMiddleware` is much deeper but less local: it reads query selection, considers a session Workspace, looks up the Workspace, decides between local execution and remote proxying, and provides `WorkspaceRouteContext`. See its [context and middleware definitions](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/opencode/src/server/routes/instance/httpapi/middleware/workspace-routing.ts#L17-L60), [request planning](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/opencode/src/server/routes/instance/httpapi/middleware/workspace-routing.ts#L122-L181), and [context provision](https://github.com/anomalyco/opencode/blob/3cbeef22b0baaa639ae1fe24c796f0a9acd76405/packages/opencode/src/server/routes/instance/httpapi/middleware/workspace-routing.ts#L190-L247).

OpenCode is not a close authorization analogue for Recount: its server password authenticates access to the whole process, and Workspace selection does not verify a user-to-Workspace membership. It is useful evidence for declaration/implementation placement, not for the membership seam.

### Depth assessment

The newer protocol/server split has good locality:

- The protocol interface says which context a route receives and which failures are visible.
- The server adapter owns request parsing and resolution.
- Callers receive leverage from `LocationServices` rather than learning how directory and Workspace selection initialize runtime state.

The older `WorkspaceRoutingMiddleware` has substantial depth, but it combines selection, resolution, execution placement, synchronization fencing, and proxying. The deletion test says it earns its existence—deleting it would spread significant complexity—but its interface hides several reasons to change. Recount should not copy that entire cluster into Workspace authorization middleware.

## Hazel

### Error model

Hazel does not import Effect's built-in `HttpApiError` classes in its application source. It defines custom errors such as `UnauthorizedError` and `InternalServerError` as `Schema.TaggedErrorClass` values and annotates them with `httpApiStatus: 401` and `500`. `PermissionError` similarly carries status 403. See [`packages/domain/src/errors.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/domain/src/errors.ts#L1-L69) and [`packages/domain/src/scopes/permission-error.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/domain/src/scopes/permission-error.ts#L1-L21).

Those errors are reused in RPC declarations. For example, organization RPCs declare capability-specific errors alongside the shared `UnauthorizedError` and `InternalServerError`; they do not substitute `HttpApiError.Unauthorized` or `InternalServerError`. See [`packages/domain/src/rpc/organizations.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/domain/src/rpc/organizations.ts#L59-L118).

Hazel serves those RPC declarations through `RpcServer.layerHttp` at `/rpc`. The status annotations are useful to Hazel's separate typed HTTP interface, while RPC failures remain declared data in the RPC interface. Hazel's vendored Effect implementation constructs the RPC HTTP response without a status override, so `httpApiStatus` does not select a per-call HTTP status there. See [`apps/backend/src/index.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/backend/src/index.ts#L88-L104) and the [vendored `RpcServer` response construction](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/.context/effect/packages/effect/src/unstable/rpc/RpcServer.ts#L1015-L1036).

One caution for Recount: Hazel's `InternalServerError` includes optional `detail` and `cause`, so it can serialize implementation information unless every caller carefully redacts it. Recount's opaque unexpected error is a safer public interface.

### Authentication and organization resolution

Hazel's client-safe domain module declares both:

- an HTTP `Authorization` middleware that provides `CurrentUser.Context`; and
- an RPC `AuthMiddleware` that provides the same context.

See [`packages/domain/src/current-user.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/domain/src/current-user.ts#L17-L55) and [`packages/domain/src/rpc/middleware.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/domain/src/rpc/middleware.ts#L20-L51).

The backend adapter reads the bearer header, distinguishes Clerk JWTs from bot tokens, invokes `SessionManager` or repository lookups, and provides `CurrentUser.Context`. See [`apps/backend/src/rpc/middleware/auth.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/backend/src/rpc/middleware/auth.ts#L30-L123). `SessionManager` separately verifies Clerk tokens, resolves the local User, and lazily synchronizes organization membership. The normal Clerk authentication adapter deliberately leaves `CurrentUser.organizationId` undefined rather than trusting the token's active organization as request scope. See [`apps/backend/src/services/session-manager.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/backend/src/services/session-manager.ts#L13-L114) and [`packages/auth/src/consumers/backend-auth.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/auth/src/consumers/backend-auth.ts#L162-L177).

Organization authorization is not folded into authentication middleware. The separate `OrgResolver` module takes an Organization ID and required scope, reads the authenticated `CurrentUser`, loads membership, derives scopes from the persisted role, and rejects insufficient access. It also offers deeper entry points that resolve Organization scope from a Channel or Message. See [`apps/backend/src/services/org-resolver.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/backend/src/services/org-resolver.ts#L10-L79) and its [Channel and Message resolution paths](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/backend/src/services/org-resolver.ts#L108-L187).

This is the closest reference to Recount's intended split:

- Middleware extracts and verifies credentials, then yields authenticated User data.
- A separate resolver consumes authenticated User plus an untrusted organization selector or an entity-derived Organization ID.
- Policies and handlers call the resolver at the point where the required scope is known.

Hazel does not create one Organization context for every RPC. Many payloads carry an Organization ID, while entity-scoped operations derive it through Channel or Message lookup. Recount's single active Workspace model makes a request-scoped `WorkspaceContext` more useful, but the resolver should remain reusable independently of that middleware.

### Depth assessment

Hazel gains leverage from one `OrgResolver` interface across many policy modules, and the membership lookup stays local. Its deeper `fromChannelWithAccess` and `fromMessage` methods also hide repeated traversal.

There is some shallowness in the middleware placement: nearly every RPC declaration repeats `.middleware(AuthMiddleware)`, and `CurrentUser.Schema` includes `organizationId` and `role` even though the resolver re-reads persisted membership. Recount's smaller `SessionContext` and separate `WorkspaceContext` have a cleaner interface for the chosen model.

## Executor

### Error model

Executor uses Effect HttpApi extensively but still defines custom errors. Its publishable SDK defines an opaque `InternalError` with a `traceId` and `httpApiStatus: 500`. Its shared account interface defines custom `AccountUnauthorized`, `AccountForbidden`, `AccountNoOrganization`, and `AccountError` schemas with status annotations. See [`packages/core/sdk/src/api-errors.ts`](https://github.com/UsefulSoftwareCo/executor/blob/a7c468944837cfe097f03f69d612bde31903f284/packages/core/sdk/src/api-errors.ts#L1-L21) and [`packages/core/api/src/account/api.ts`](https://github.com/UsefulSoftwareCo/executor/blob/a7c468944837cfe097f03f69d612bde31903f284/packages/core/api/src/account/api.ts#L20-L47).

Its provider-neutral identity seam likewise defines custom `Unauthorized`, `NoOrganization`, and `Unavailable` errors with fixed statuses 401, 403, and 503. The error values can carry optional provider-specific render hints, but their tags and statuses remain shared. See [`packages/core/api/src/server/identity.ts`](https://github.com/UsefulSoftwareCo/executor/blob/a7c468944837cfe097f03f69d612bde31903f284/packages/core/api/src/server/identity.ts#L75-L113).

Executor also shows why the adapter location matters. When identity resolution runs in `HttpRouter` middleware outside typed HttpApi endpoint handling, self-host explicitly catches the custom errors and constructs 401/403/503 responses. Cloud uses a different rendering strategy to preserve its JSON shape. See [`packages/core/api/src/server/execution-stack-middleware.ts`](https://github.com/UsefulSoftwareCo/executor/blob/a7c468944837cfe097f03f69d612bde31903f284/packages/core/api/src/server/execution-stack-middleware.ts#L63-L104) and the [middleware factory](https://github.com/UsefulSoftwareCo/executor/blob/a7c468944837cfe097f03f69d612bde31903f284/packages/core/api/src/server/execution-stack-middleware.ts#L108-L180).

Thus status annotation does not eliminate transport adapters. It lets typed HttpApi render the error where that machinery owns the response; other seams still map the same custom error explicitly.

### Authentication and organization resolution

Executor defines one small provider-neutral `IdentityProvider` interface:

```text
authenticate(request) -> Principal | Unauthorized | NoOrganization | Unavailable
```

It also defines the `AuthContext` consumed downstream. See [`packages/core/api/src/server/identity.ts`](https://github.com/UsefulSoftwareCo/executor/blob/a7c468944837cfe097f03f69d612bde31903f284/packages/core/api/src/server/identity.ts#L24-L69) and the [`IdentityProvider` interface](https://github.com/UsefulSoftwareCo/executor/blob/a7c468944837cfe097f03f69d612bde31903f284/packages/core/api/src/server/identity.ts#L114-L138).

This is a real seam under the “two adapters” test:

- self-host supplies a Better Auth adapter that accepts cookie, bearer session, or bearer key and returns the neutral principal ([`apps/host-selfhost/src/auth/identity.ts`](https://github.com/UsefulSoftwareCo/executor/blob/a7c468944837cfe097f03f69d612bde31903f284/apps/host-selfhost/src/auth/identity.ts#L31-L87));
- cloud supplies a WorkOS adapter that resolves bearer keys/JWTs or sealed sessions ([`apps/cloud/src/auth/workos-auth-provider.ts`](https://github.com/UsefulSoftwareCo/executor/blob/a7c468944837cfe097f03f69d612bde31903f284/apps/cloud/src/auth/workos-auth-provider.ts#L329-L371)).

Cloud treats the request's organization selector as untrusted. It reads a header-derived selector, resolves slug or ID, and performs a live membership check before producing a principal. The session's organization does not silently determine active scope. See [`apps/cloud/src/auth/organization.ts`](https://github.com/UsefulSoftwareCo/executor/blob/a7c468944837cfe097f03f69d612bde31903f284/apps/cloud/src/auth/organization.ts#L73-L131) and the [session principal resolver](https://github.com/UsefulSoftwareCo/executor/blob/a7c468944837cfe097f03f69d612bde31903f284/apps/cloud/src/auth/workos-auth-provider.ts#L280-L315).

This closely validates Recount's decision that `lastActiveWorkspaceId` is routing preference, not request authority.

Executor differs from Recount in one important way: its shared identity interface returns an already organization-scoped `Principal`. The host adapter owns both credential validation and organization membership resolution. That is appropriate because its two adapters have materially different organization semantics: WorkOS cloud is multi-organization and verifies live membership; Better Auth self-host is a seeded single-organization installation. Recount expects several future adapters to share the same Workspace membership repository, so a separate `WorkspaceContextResolver` seam offers more locality and leverage than forcing that lookup into every authentication adapter.

### Depth assessment

Executor has the deepest identity module of the three:

- the interface is one `authenticate(request)` operation;
- credential precedence, provider calls, organization selection, membership verification, and failure classification stay behind it;
- two production adapters make the seam real;
- downstream handlers only learn `AuthContext`.

The deletion test passes strongly: deleting `IdentityProvider` would spread provider selection and principal normalization across the shared execution middleware, MCP handling, tests, and host assembly.

Recount should borrow the normalization and adapter plurality, but not necessarily the exact combined interface. Recount's proposed chain keeps stronger locality for shared Workspace membership behavior:

```text
backend request middleware
  -> authentication adapter
  -> SessionContext
  -> Workspace selector extraction
  -> runtime-server WorkspaceContextResolver
  -> WorkspaceContext
  -> flow module
```

That gives future bot, CLI, and public HTTP adapters leverage from the same resolver without requiring them to imitate browser cookie handling.

## Recommendation for Recount

### Keep custom RPC errors

The reference projects do not support replacing Recount's custom RPC error schemas wholesale with `HttpApiError`:

- Hazel and Executor use custom errors even where they also need HTTP statuses.
- OpenCode's newer protocol module moved toward custom, annotated errors.
- Built-in `HttpApiError` remains useful in OpenCode's HTTP-only implementation for genuinely generic malformed-request or transport failures.

Keep custom errors where the caller can act on the meaning:

- `AuthenticationRequiredError`
- `WorkspaceAccessDeniedError`
- domain/capability errors

Keep a custom opaque `UnexpectedError` for RPC rather than exposing a cause. If the same errors later participate directly in an Effect HttpApi interface, either annotate those custom schemas with `httpApiStatus` or define a thin HTTP-only mapping module. Choose based on whether HTTP and RPC intentionally promise the same public error shape.

The status annotation itself does not damage the seam. The coupling cost comes from making a transport-generic caller understand an HTTP-specific error vocabulary or response shape. A custom schema with optional HTTP metadata preserves a stable semantic interface while still giving the HTTP adapter a default status.

### Keep middleware and resolver separate

The three references collectively support the split:

- OpenCode separates client-safe middleware declarations from server adapters.
- Hazel separates bearer extraction/authentication from organization membership and scope resolution.
- Executor proves the value of one normalized identity interface with multiple authentication adapters, while keeping provider-specific organization selection inside the relevant adapter.

For Recount:

- `packages/rpc` should own only client-safe middleware declarations and versioned error/request/response schemas.
- `apps/backend` should own the RPC middleware adapter that reads cookies, bearer credentials, and `x-recount-workspace-id`.
- `packages/runtime-server` should own the reusable `WorkspaceContextResolver` interface and authoritative membership adapter.
- Flow modules should consume `SessionContext` and `WorkspaceContext`, yielding only the fields they actually need.

This placement keeps transport extraction local to the backend adapter and Workspace trust local to runtime-server. The resulting resolver seam is real as soon as browser RPC and one future bot/CLI/public HTTP adapter both use it.

## Bottom line

The closest evidence is Hazel for the **split** and Executor for the **depth**:

- Hazel authenticates into a current User context, then resolves organization membership and scopes through a separate module.
- Executor puts multiple authentication adapters behind one small identity interface and uses custom status-annotated errors rather than Effect's built-ins.
- OpenCode uses built-ins selectively, but its newer protocol direction also defines custom status-annotated errors and separates middleware declarations from live adapters.

So the current Recount direction is sound: custom RPC errors, backend request middleware, and a reusable runtime-server Workspace resolver. If HTTP arrives later, add status metadata or a thin HTTP adapter then; do not make the RPC interface speak `HttpApiError` merely to reserve that possibility.
