# Reference architecture comparison

Date: 2026-10-12. **Evidence and proposals, not accepted implementation policy.**

## Question and method

Compare the repositories configured in `opencode.jsonc` with Recount's [Workspace Access proposal](cross-capability-design-2026-10-12.md) and preserved future runtime seam. Trace actual behavior, authority, composition, and transaction mechanisms rather than classify a repository from its folders or dependency list.

All 16 cached references were inspected read-only, without fetching, resetting, or changing them. OpenCode uses the configured **beta** checkout. The recorded commits below identify the inspected snapshots, not necessarily latest upstream or running production deployments. The source review did not execute reference applications or tests.

The visual atlas is `~/.agent/diagrams/recount-reference-architecture-atlas.html`. It contains Recount's proposed server and deferred future views plus 16 reference diagrams, with 110 commit-pinned source links. All those links' paths and line spans were validated against their recorded Git objects. Native SVG, controls, text bounds, and page overflow were browser-checked in light/dark modes and desktop/mobile widths.

Ten references strongly fit the substantial-Effect or modular business-core comparison. Effect is separately labeled as a foundation library; Plane as a weak-encapsulation contrast; Zero, Element, Octo, and Tailscale as adjacent sync/client/daemon views. This distinction does not deny that clients and daemons can be modular applications. A modular core can coexist with separate workers and remote resources.

## Screening register

Effect versions are source declarations, not independently measured deployed versions. Negative dependency evidence is scoped to inspected manifests, imports, or scans, not universal absence.

| Alias | Observed core | Effect declaration | Branch | Inspected commit |
| --- | --- | --- | --- | --- |
| effect | Library foundation, not application monolith | 4.0.3 | main | `118deefe7c02089b1bc5d202ce3225f05a98cd04` |
| hazelChat | Modular API core; broader Worker/DO/gateway product | 4.0.1 | main | `e1ecc97662577068d0d174a595673a1a23acc13c` |
| maple | Effect-heavy API collaboration; multiple deployables | 4.0.1 | main | `26c40d616357f8f5491c37c582f99c9e779b8289` |
| executor | Effect runtime/plugin platform; self-host modular slice | 4.0.0-beta.59 | main | `a54b513e81759370295291c8157ab473f2a53871` |
| opencode | Effect-heavy application core; network/embedded hosts | 4.0.0-rc.112 | beta | `e5ecb5719de37759e06c57ff05ffc668e98f6f30` |
| overseer | Early runnable Effect application; HTTP to Workspace DO | 4.0.0-rc.112 | main | `9810d13bb930144ba92a00bc99401fcb886cb8e7` |
| element | Modular Matrix client, not homeserver | Not established as core | develop | `171955a9e208e8aca41383a786c3f73341e8f76c` |
| octo | Modular browser/extension client, backend external | Not established as core | main | `17c6728634ff97d5aa6dd30ba363d1b9e32ce901` |
| tailscale | Cohesive Go daemon with remote control/data planes | Not in inspected Go core | main | `3bb8a906c27738c7904ef301c9539da763181f85` |
| medusa | Workflow-orchestrated modular commerce core | Not established as core | develop | `146c46b0ad1146b40595c8ef586c4d5890982603` |
| vendure | Nest service-layer monolith plus same-core worker | Not established as core | master | `8dbcf94b52d3a5c435cdfd638a6e4a8adea78778` |
| twenty | Nest modular CRM core plus queue worker | Not established as core | main | `2e8b29b836a366e7a6b4e068902c64d07db56928` |
| zero | Synchronization infrastructure, not business-capability owner | Not established as core | main | `d545bc7e2b7cccdfd4408e89fb71bc74f21e6aca` |
| plane | Django shared-ORM business core; weak operation encapsulation | 3.20.0 localized to live/PDF export | preview | `bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c` |
| openchart | Modular local application/runtime with atomic resource transitions | 4.0.0-rc.112 | main | `c9fdaa58c342c89581c58defaf9e71bc5cac2187` |
| fold | Effect agent framework/CLI, not business server monolith | 4.0.0 | main | `e3a8aeb3ed62398cd6221c9bd13ba3d3cf88b567` |

## What the comparison changes—and does not change

### Ownership: borrow distinctions, not an entire framework

**Medusa** is the strongest explicit peer-orchestration comparison. Cart completion invokes an Order module operation through a step/container contract; compensation calls the owner rather than its repository. Order creation owns local transaction-manager injection. Workflow state, locking, compensation, and grouped event release do not establish one SQL transaction across the complete commerce workflow.

**Maple** is a useful consumer-policy example: the destination owner consumes current organization-member facts for recipient selection or invokes the Hazel OAuth owner for remote webhook creation. It owns authorization/validation, secret handling, and local row construction. Remote provisioning precedes local persistence, with no compensation shown in the traced action. Its server-bound Effect services are not Recount's runtime-agnostic shared operations.

Recount implication: keep direct owning-operation calls for behavior and narrow facts for consuming decisions. Use named outer workflows for genuine peers, but a two-path admission lifecycle does not justify importing a commerce saga engine.

Sources:

- [Medusa cart-completion workflow](https://github.com/medusajs/medusa/blob/146c46b0ad1146b40595c8ef586c4d5890982603/packages/core/core-flows/src/cart/workflows/complete-cart.ts#L354-L738)
- [Medusa owner invocation and compensation](https://github.com/medusajs/medusa/blob/146c46b0ad1146b40595c8ef586c4d5890982603/packages/core/core-flows/src/order/steps/create-orders.ts#L31-L50)
- [Medusa local Order transaction](https://github.com/medusajs/medusa/blob/146c46b0ad1146b40595c8ef586c4d5890982603/packages/modules/order/src/services/order-module-service.ts#L710-L753)
- [Maple destination behavior](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/services/alerts/AlertDestinationsService.ts#L324-L584)
- [Maple identity facts](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/services/org/OrgMembersService.ts#L49-L143)
- [Maple remote webhook write](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/services/auth/HazelOAuthService.ts#L534-L598)

### Admission: cohesive outcomes exist, but ownership is mixed

**Hazel** acceptance coordinates guest channel/membership/mount writes, participants, invitation state, and synchronous derived-access projection through a shared transaction context. Considerable choreography remains in RPC. Its recipient must already be an administrator of the joining organization—different from Recount's not-yet-admitted recipient. Its database bridge is not evidence of Recount's nested-transaction or outermost post-commit guarantees.

**Twenty** deliberately exports an invitation service and invokes role, onboarding, and email behavior, while also using repositories for peer entities. Email `send` submits a retry-configured job; it is not delivered email. Token writes, enqueue, and separately transactional onboarding do not have a demonstrated combined atomic scope. Privileged sender lookup is explicit, not a model to copy casually.

**Plane** is the contrast: an HTTP view directly coordinates invitation, membership, and User ORM writes. Acceptance applies invitation role to existing membership, unlike Recount's preserve-role semantics. No encompassing acceptance transaction is established in the inspected method/settings. Real Effect use is localized to its separate live/PDF feature, not its Django write core.

Recount implication: access-grant consequences should be hidden behind a complete owning outcome. These examples do not prove that every entity requires its own operation or that Recount needs an authorization-evidence framework between two local owners. Workspace Access remains a reasoned proposal, not a conclusion forced by the references.

Sources:

- [Hazel acceptance sequence](https://github.com/HazelChat/hazel/blob/e1ecc97662577068d0d174a595673a1a23acc13c/apps/backend/src/rpc/handlers/connect-shares.ts#L178-L483)
- [Hazel synchronous access projection](https://github.com/HazelChat/hazel/blob/e1ecc97662577068d0d174a595673a1a23acc13c/apps/backend/src/services/channel-access-sync.ts#L95-L231)
- [Hazel transaction context](https://github.com/HazelChat/hazel/blob/e1ecc97662577068d0d174a595673a1a23acc13c/packages/db/src/services/database.ts#L103-L245)
- [Twenty invitation operation](https://github.com/twentyhq/twenty/blob/2e8b29b836a366e7a6b4e068902c64d07db56928/packages/twenty-server/src/engine/core-modules/workspace-invitation/services/workspace-invitation.service.ts#L49-L483)
- [Twenty module exports and repository dependencies](https://github.com/twentyhq/twenty/blob/2e8b29b836a366e7a6b4e068902c64d07db56928/packages/twenty-server/src/engine/core-modules/workspace-invitation/workspace-invitation.module.ts#L15-L28)
- [Twenty queued email](https://github.com/twentyhq/twenty/blob/2e8b29b836a366e7a6b4e068902c64d07db56928/packages/twenty-server/src/engine/core-modules/email/email.service.ts#L11-L24)
- [Plane view-owned admission](https://github.com/makeplane/plane/blob/bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c/apps/api/plane/app/views/workspace/invite.py#L36-L233)
- [Plane localized Effect service](https://github.com/makeplane/plane/blob/bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c/apps/live/src/services/pdf-export/pdf-export.service.ts#L7-L112)

### Lifetime and executor seams: scoped composition, not accidental authority

**Fold** creates a fresh per-session Layer memo map; shared infrastructure, selected model/tool runtimes, and session execution have distinct lifetimes. Its optional JSONL adapter serializes append and fsync before announcing persisted rows. The default log is memory. Log order does not roll back model or tool consequences.

**OpenCode beta** admits input, wakes process-local execution, selects Instance context, and runs model/tool fibers. Short durable publications atomically update projectors, execution claims, sequence, and optional payload history. Its transaction-local `commit` callback is not an after-commit hook; provider and filesystem effects remain outside rollback. Configurable history retention and an initialization-cycle workaround limit sweeping “perfectly acyclic event architecture” claims.

**Overseer** demonstrates a host-selected typed HTTP client to a per-Workspace Durable Object, whose SQLite operation owns initialization atomicity. Its authenticated Actor is not consumed by the traced Workspace policy. Same-ID DO initialization is repeatable, but the public create generates a new ID. Initialized queue infrastructure is not evidence of an integrated event-sourced Workspace write path.

Recount implication: fresh actor-bound composition is useful; an SDK that delegates remotely is not the deferred local shared-workflow executor. Identity, service availability, targeting/provenance, and permission remain different concepts.

Sources:

- [Fold fresh per-session graph and send gate](https://github.com/humanlayer/fold/blob/e3a8aeb3ed62398cd6221c9bd13ba3d3cf88b567/packages/fold-core/src/Api/StartSession.ts#L484-L754)
- [Fold fsync-before-publication](https://github.com/humanlayer/fold/blob/e3a8aeb3ed62398cd6221c9bd13ba3d3cf88b567/packages/fold-agent/src/EventLog/JsonlLayer.ts#L146-L239)
- [OpenCode scoped execution](https://github.com/anomalyco/opencode/blob/e5ecb5719de37759e06c57ff05ffc668e98f6f30/packages/core/src/session/execution.ts#L59-L151)
- [OpenCode publication semantics](https://github.com/anomalyco/opencode/blob/e5ecb5719de37759e06c57ff05ffc668e98f6f30/packages/core/src/bus.ts#L182-L475)
- [OpenCode provider/tool step](https://github.com/anomalyco/opencode/blob/e5ecb5719de37759e06c57ff05ffc668e98f6f30/packages/core/src/session/runner/step.ts#L65-L145)
- [Overseer HTTP/DO client seam](https://github.com/dmmulroy/overseer/blob/9810d13bb930144ba92a00bc99401fcb886cb8e7/apps/api/src/durable-objects/workspaces/workspace-client.ts#L48-L154)
- [Overseer local create transaction](https://github.com/dmmulroy/overseer/blob/9810d13bb930144ba92a00bc99401fcb886cb8e7/apps/api/src/durable-objects/workspaces/workspace-database.ts#L83-L234)

### Commit, observers, and durable delivery are distinct

**Executor** binds tenant/subject and host adapters, then enforces policy/approval before credential resolution and plugin invocation. Its outermost transaction owns an in-memory hook queue; nested calls reuse active context. Rollback discards hooks, but required finalizers can fail after the DB commit. It is not a crash-safe outbox, and its central platform coordinator is not evidence of independent deep business capabilities.

**Vendure** propagates transaction-bearing RequestContext into service/repository calls. Omitting that context can escape the transaction. Blocking event handlers participate in the publisher scope; ordinary context-bearing observers wait for commit and suppress rollback events. The in-process EventBus does not establish durable replay. Stock collaboration in the traced order mutation is conditional, not a mandatory effect of ordinary active-cart addition.

**OpenChart** resolves facts before a SQLite transaction, then applies a revision-checked multi-resource alert action inside it. Alert Event, persisted Post, and optional rule disabling share atomic scope. The observer subsequently publishes an ID to an in-process Bus. Persisted Post is a row, not an external publication; the later Bus announcement has a crash gap.

**Effect** supplies Context, Layer sharing, Scope lifetime, and SQL transaction primitives—not product authority or module ownership. Its cached 4.0.3 foundation differs from Recount's installed 4.0.2 and several references' beta/RC imports; samples are not assumed interchangeable.

Recount implication: an outermost delivery wrapper or runtime post-commit mechanism must have an explicit contract. Neither that mechanism nor a queue alone establishes durable invitation delivery. Avoid broad transaction promises over provider I/O.

Sources:

- [Executor tenant/subject composition](https://github.com/UsefulSoftwareCo/executor/blob/a54b513e81759370295291c8157ab473f2a53871/packages/core/api/src/server/scoped-executor.ts#L265-L349)
- [Executor outermost hook queues](https://github.com/UsefulSoftwareCo/executor/blob/a54b513e81759370295291c8157ab473f2a53871/packages/core/sdk/src/fuma-runtime.ts#L229-L405)
- [Vendure transaction-context manager](https://github.com/vendurehq/vendure/blob/8dbcf94b52d3a5c435cdfd638a6e4a8adea78778/packages/core/src/connection/transactional-connection.ts#L81-L192)
- [Vendure blocking/commit-aware event semantics](https://github.com/vendurehq/vendure/blob/8dbcf94b52d3a5c435cdfd638a6e4a8adea78778/packages/core/src/event-bus/event-bus.ts#L98-L342)
- [OpenChart resolve/apply executor](https://github.com/longsurf-ai/openchart/blob/c9fdaa58c342c89581c58defaf9e71bc5cac2187/server/lib/resource/transactor.ts#L8-L33)
- [OpenChart revision-checked atomic action](https://github.com/longsurf-ai/openchart/blob/c9fdaa58c342c89581c58defaf9e71bc5cac2187/server/resources/macros/record-alert-fire.ts#L21-L124)
- [OpenChart observer's post-transaction announcement](https://github.com/longsurf-ai/openchart/blob/c9fdaa58c342c89581c58defaf9e71bc5cac2187/server/alert/alert.ts#L107-L280)
- [Effect SQL foundation](https://github.com/Effect-TS/effect/blob/118deefe7c02089b1bc5d202ce3225f05a98cd04/packages/effect/src/sql/SqlClient.ts#L382-L489)

### Adjacent references remain useful, without changing their category

- **Zero:** upstream application mutation transactions are different from cache replication/network synchronization. It is relevant to ADR-0003's future synchronization decisions, not evidence that admission needs a new coordinator or that the whole cache shares one transaction.
- **Element:** a configured Matrix SDK client and local sync stores are reusable client seams; the authoritative homeserver is not in this repository.
- **Octo:** concrete client-module registration and injected credential/scope callbacks can remove client import cycles; they do not establish backend authorization or transaction semantics.
- **Tailscale:** LocalBackend is a deep state-machine owner between frontends, controlclient, engine, and state storage. This supports behavioral cohesion, not a SQL/business-domain interpretation of its daemon.

Sources:

- [Zero worker composition](https://github.com/rocicorp/mono/blob/d545bc7e2b7cccdfd4408e89fb71bc74f21e6aca/packages/zero-cache/src/server/main.ts#L47-L180)
- [Zero application transaction interface](https://github.com/rocicorp/mono/blob/d545bc7e2b7cccdfd4408e89fb71bc74f21e6aca/packages/zero-server/src/process-mutations.ts#L47-L140)
- [Element configured client and local stores](https://github.com/element-hq/element-web/blob/171955a9e208e8aca41383a786c3f73341e8f76c/apps/web/src/utils/createMatrixClient.ts#L120-L194)
- [Octo concrete client-module composition](https://github.com/Mininglamp-OSS/octo-web/blob/17c6728634ff97d5aa6dd30ba363d1b9e32ce901/apps/web/src/chatBootstrap.tsx#L104-L121)
- [Octo credential/scope adapter callbacks](https://github.com/Mininglamp-OSS/octo-web/blob/17c6728634ff97d5aa6dd30ba363d1b9e32ce901/packages/dmworkbase/src/Service/APIClient.ts#L38-L137)
- [Tailscale owning state-machine definition](https://github.com/tailscale/tailscale/blob/3bb8a906c27738c7904ef301c9539da763181f85/ipn/ipnlocal/local.go#L219-L246)

## Recommendation and remaining uncertainty

Keep Recount's policy-owning shared operations, runtime adapters, explicit trusted actors, and deferred client seam. Prefer a deep admission owner where it removes access-grant knowledge from callers; use named outer workflows for independent owners and consumer-shaped ports where real adaptation exists. This comparison reinforces that selective pattern rather than selecting one reference as a complete template.

It does **not** settle Workspace Access ownership, bootstrap privilege placement, competing invitation transition outcomes, transaction-time revocation, notification guarantees, or future local executor protocols. Those require Recount decisions. No concurrency reproductions, provider-delivery tests, security proofs, benchmarks, or production-configuration queries were performed. No reference source was copied into application code; no dependencies were changed.
