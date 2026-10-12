# Cross-capability collaboration: invitations as an architectural stress test

Date: 2026-10-12. Status: **research and design proposal, not accepted implementation policy**.

## Question and scope

Workspace Invitations introduce writes across identity, Workspaces, and Workspace Members. What reusable pattern should Recount adopt without turning every new feature into another repository escape hatch, orchestration tier, or dependency cycle?

This investigation interprets “backpressure” as architectural pressure, not a measured throughput problem. It examines the current working tree, including unfinished invitation changes, against HEAD `41aaed7`. It does not propose executing the deferred client runtime, changing product rules, adopting microservices, or changing the Screenpipe dependency.

The [architecture guide](../module-and-runtime-architecture.md), [ADR-0008](../adr/0008-authoritative-capability-operations.md), and [ADR-0003](../adr/0003-defer-optimistic-runtime-preserve-command-seam.md) remain authoritative. Any proposal here that changes ownership or public interfaces needs a subsequent explicit decision. External evidence and its limitations are collected in the [primary-source companion](cross-capability-primary-sources-2026-10-12.md).

## Executive recommendation

Keep Recount's policy-owning capability operations and runtime adapters. Do not replace them with a universal workflow engine or event bus.

Use a **small set of explicit collaboration patterns**, selected by who owns the decision:

1. **Another capability's facts:** use a deliberately exposed, read-only command-side fact interface. The consuming capability owns its decision.
2. **Another capability's behavior:** invoke its owning operation. Preserve its policy and trusted authority.
3. **A genuinely multi-capability outcome:** use a named outer workflow, with one atomic scope and explicit authority. Do not manufacture synthetic Commands.
4. **One policy split across entity-shaped folders:** deepen the module so the whole decision has one owner. Do not add indirection merely to preserve those folders.
5. **An external consequence:** keep its failure and delivery semantics separate from the database mutation. Adopt durable delivery only when the product requires it.

For invitations specifically, prefer a logical **Workspace Access module** owning invitations and membership admission together. This is a proposed technical module name, not a replacement for the product vocabulary. Keep Workspace metadata, global User identity, Time Tracking, and membership self-profile updates outside its admission implementation.

The central distinction is:

> Creating a Workspace Member is not just inserting a valid entity. It is granting access under a particular admission rule.

Do not expose a generic public `createMember(workspaceId, userId, role)` operation merely to replace today's repository call. That would move the insert without owning the reason the grant is legitimate.

## 1. What the current code actually does

### Useful existing depth

[ProjectOperations](../../packages/modules/src/project/project-operations.ts) owns Project creation and updates, including Client-assignment checks. [IntegrationOperations](../../packages/runtime-server/src/modules/integrations/integration-operations.ts) constructs a derived Project and invokes `ProjectOperations.create` inside an outer transaction. It does not invent a second Project write path or a synthetic Command.

[TimeTrackingOperations](../../packages/modules/src/time-tracking/time-tracking-operations.ts) derives ownership from `WorkspaceActor`, checks Project and Activity facts, owns Time Entry transitions, and executes through narrow repository ports. The caller does not need to orchestrate those checks.

Those are valuable seams. Deleting their implementations would cause substantial policy and ordering knowledge to reappear in callers. Preserve them.

### The invitation pressure point

[Recipient acceptance](../../packages/runtime-server/src/modules/workspace-invitation/workspace-invitation-recipient-operations.ts) currently:

1. Captures `SessionActor`, not `WorkspaceActor`.
2. Reloads the User and requires a verified matching email.
3. Loads the invitation and target Workspace.
4. Looks for existing membership.
5. Handles sequential repeated acceptance without changing an existing role.
6. Requires a pending, unexpired invitation for a new acceptance.
7. Constructs a system-derived Workspace Member with role `member`.
8. Calls `WorkspaceMemberCreationRepository.insert` directly.
9. Changes invitation status in the same transaction.

[Workspace creation](../../packages/runtime-server/src/modules/workspace/workspace-creation-operations.ts) also constructs and inserts a Workspace Member directly, with role `owner`. It coordinates Workspace creation, initial membership, and the Session's last-active Workspace.

The [creation repository](../../packages/runtime-server/src/modules/workspace-member/workspace-member-creation-repository.ts) accepts a complete Workspace Member and an explicit Workspace ID. It does not authorize admission. At the time of this analysis, a construction helper delegated authorization and persistence to its caller. It has since been replaced by [creation operations](../../packages/runtime-server/src/modules/workspace-member/workspace-member-creation-operations.ts), which constructs and persists membership from explicit inputs; admission authorization remains with the calling workflow. This is a documented design, not a concealed defect.

However, it creates two answers to “who owns a capability write?”:

- Project writes go through Project's owning operation.
- Membership admission is authorized by outer workflows, then persisted through a public insert port.

The [architecture guide](../module-and-runtime-architecture.md#server-execution) describes the latter exception, while ADR-0008 states the general owning-operation rule. The design question is whether to formalize a narrow privileged construction protocol or redraw the module around access-grant behavior.

### The graph is not currently cyclic

Relevant dependencies, written as caller → dependency:

- Time Tracking → Project facts and Activity facts.
- Project → Client facts.
- Integration import → Project operations.
- Invitation management → Workspace facts and membership facts.
- Invitation acceptance → User facts, Workspace facts, membership facts, membership insert port.
- Workspace creation → Workspace insert port, membership insert port, Session persistence.

There is no observed need to break an existing cycle with a message bus. The pressure is about policy ownership, exported authority, and where future dependencies will accumulate.

### A folder is not automatically a separate policy owner

Workspace Invitation and Workspace Member are distinct entities. That does not establish that invitation acceptance and membership admission must be separate public modules.

Conversely, sharing a transaction or a database does not prove two capabilities should merge. Project and Client still have different behavior and an intelligible dependency direction.

The useful diagnostic is: **are the callers coordinating independent decisions, or reconstructing one decision that the current seams have split apart?**

## 2. Separate four questions that currently feel like one

| Question | Example | Owner in the proposed pattern |
| --- | --- | --- |
| What entity represents the state? | Workspace Member; Workspace Invitation | Domain schemas remain explicit |
| Who decides this action is legitimate? | A verified recipient may join via this pending invitation | Workspace Access admission operation |
| Which writes must be atomic? | Membership admission and invitation acceptance | Owning operation or named outer workflow |
| Where can this execute? | Server-only acceptance versus future shared Time Tracking execution | Runtime composition and the preserved command/port seam |

Do not use a packaging decision to answer all four. An entity may be shared with forms while its operation is server-only. A server-only workflow may call a shared operation. A logical module may span shared domain schemas and private runtime implementations.

## Alternative designs examined

Three independent design passes explored materially different seams. The recommendation is a comparison, not an assumption that the first shape considered was inevitable.

### Alternative A: one deep Workspace Access module

The external interface exposes management (`invite`, `cancel`), recipient (`inspect`, `accept`), and provisioning (`createWorkspace`) facets under their respective authority scopes. Separate query modules remain appropriate; combining all reads into `listAccess` would reduce method count but could overfetch or unnecessarily couple queries.

Invitation persistence and membership admission are private implementation details of one policy owner:

```ts
yield * accessRecipient.accept(invitationId);
// Caller does not supply a role, construct a membership, or handle admission evidence.
```

**Depth:** high at the recipient interface because the full admission decision is hidden. **Locality:** strongest for access-grant changes. **Seam placement:** outside the entire admission protocol, with internal seams for persistence and external adapters.

**Cost:** it is a real ownership change, with a security-sensitive implementation. Provisioning can make the name too broad if unrelated onboarding behavior accumulates. Avoid including all Workspace data or every member-profile operation.

**Best fit:** several closely related admission paths whose correctness requires the same policy knowledge.

### Alternative B: named outer workflows above independent owners

Expose a complete `AcceptWorkspaceInvitationWorkflow.accept(id)` outcome, while invitation and membership owners expose separate internal participation actions:

```ts
const evidence = yield * invitations.prepareAcceptance(id);
const receipt = yield * members.fromInvitation(evidence);
yield * invitations.completeAcceptance(evidence, receipt);
```

The outer workflow owns order and transaction scope. Invitation owns recipient/offer policy; membership owns admission construction and preservation. A strict version needs evidence verification, matching receipts, and bootstrap provenance. It can introduce a shared server-only contract module and runtime verifier adapters.

**Depth:** good for the workflow's caller. **Locality:** strong for genuinely independent policies, weaker for one admission policy spread over preparation, verification, and completion. **Seam placement:** between each owner and the outer coordinator.

**Cost:** the interface includes a temporal protocol. Opaque objects alone do not establish authority or freshness; independently verified evidence adds constructors, lifetime handling, reads, and composition. The simplest version instead trusts the named workflow to authorize a narrow internal admission hook. That is coherent, but it deliberately gives up independent admission-owner verification.

**Best fit:** real peer capabilities with distinct policies and several orchestration outcomes. It is more machinery than two tightly coupled admission paths currently justify.

### Alternative C: consumer-owned collaboration ports

Invitation remains the main operation owner but declares interfaces for verified identity, Workspace facts, and participation:

```ts
const recipient = yield * identity.getVerifiedSelf();
// Invitation validates its offer.
yield * participation.admitSelf({ invitationId, workspaceId });
```

Runtime adapters connect these contracts to owning modules. A restricted delegated grant can authorize the membership operation without a reverse import.

**Depth:** good if adapters hide meaningful representation/runtime variation; thin if they only rename existing lookups. **Locality:** provider write rules remain local, but invitation authorization and grant issuance still need coordinated changes. **Seam placement:** at the consuming workflow's specific needs.

**Cost:** a consumer port is not automatically an authorization protocol. A restricted issuer is trusted to assert that invitation checks were performed. If membership must independently adjudicate the invitation, a verifier can reintroduce the same semantic two-way dependency behind a clean import graph.

**Best fit:** consumers and providers need different stable representations, or adapters genuinely vary. It is not a universal replacement for direct public operation calls.

### Comparison and choice

| Design | What callers no longer learn | What maintainers still coordinate | Principal risk |
| --- | --- | --- | --- |
| A: Workspace Access | The entire invitation/admission protocol | One admission implementation and its adapters | Absorbing unrelated Workspace behavior |
| B: outer workflows | Cross-owner choreography at transport | Evidence, receipt, order, and policy across owners | Turning one decision into a distributed in-process protocol |
| C: consumer ports | Provider representation and concrete wiring | Delegation contract, adapters, and provider policy | Mistaking dependency inversion for resolved ownership |

**Choose A for invitation-backed admission. Use B for actual peer coordination and C where there is real adaptation.** This is a selective pattern, not a proposal to merge every collaborating module.

Keeping the current coordinator-owned insert is also a defensible small-model tradeoff if explicitly documented as a privileged exception to ADR-0008. There are only two admission paths today; they do not justify an authorization framework by themselves. The reason to prefer A is that it centralizes the actual grant policy while making the exception unnecessary—not that the existing code is beyond repair.

### What the primary sources support—and what they do not

The [companion register](cross-capability-primary-sources-2026-10-12.md) separates facts from interpretation and provides source-specific caveats:

- Ousterhout's [modular-design notes](https://web.stanford.edu/~ouster/cgi-bin/cs190-winter18/lecture.php?topic=modularDesign) support hiding behavior, side effects, and ordering constraints, not adding pass-through methods.
- Stafford's [Service Layer](https://martinfowler.com/eaaCatalog/serviceLayer.html) supports application-level transaction/response coordination; it does not require moving all domain decisions above capabilities.
- Evans's [DDD Reference](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) and Vernon's [aggregate-design essay](https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_1.pdf) distinguish models, modules, and consistency concerns. Their aggregate guidance challenges unnecessary cross-aggregate transactions; it does not establish that every Recount folder is a separate aggregate or context.
- Fowler's [Role Interface](https://martinfowler.com/bliki/RoleInterface.html) supports consumer-shaped contracts, but not creating an adapter around every existing operation.
- Hardy's [Confused Deputy](https://css.csail.mit.edu/6.858/2012/readings/confused-deputy.html) explains why identity, selected target, and authority must be bound deliberately. It is not evidence of a demonstrated Recount exploit.
- PostgreSQL's versioned manuals distinguish atomicity, constraints, and concurrency; installed Effect 4.0.2 source establishes nested transaction behavior. Neither establishes what production isolation configuration Recount actually uses.
- Richardson's [Transactional Outbox](https://microservices.io/patterns/data/transactional-outbox.html) explains the rollback/crash gaps in external delivery. Its application to email is a proposal, not a requirement to add a broker.

No primary source can choose Recount's policy owner for us. That recommendation comes from the observed dependency and knowledge distribution in this codebase.

## 3. The holistic collaboration pattern

### Pattern A: obtain facts, own the consuming decision

Project needs to know whether a Client is archived. Project owns whether assigning that Client to a Project is allowed. Time Tracking similarly owns whether a newly assigned Activity may be archived.

That is legitimate read-only collaboration. It need not be changed into `ClientOperations.authorizeProjectAssignment`, which would make Client learn every consumer's actions.

Prefer a small interface describing the necessary facts when the existing export grants substantially more access than callers need:

```ts
// Illustrative, not a proposed exact Effect declaration.
interface ClientFacts {
  findForAssignment(
    id: ClientId
  ): Effect<Option<ClientAssignmentFacts>, LookupError>;
}
```

The return value might be an existing entity if that is already the stable, sufficient contract. Do not create a bespoke projection, service token, adapter, and test suite merely to save one harmless field. Depth includes the total knowledge imposed on maintainers.

Current Client and Project public repository tokens contain write methods as well as lookups. Callers currently use the read methods correctly; the interface is broader than the documented collaboration rule. Narrowing it is a worthwhile direction, not a reason for an immediate repository-wide split.

### Pattern B: request behavior from its owner

Integration imports should continue invoking `ProjectOperations.create`. Derived intent does not bypass Project policy, and does not need a synthetic `CreateProjectCommand`.

For a cross-capability operation, the caller must know:

- which trusted actor the implementation uses;
- whether its target scope is fixed or explicitly resolved;
- which invariant it guarantees;
- how nested atomic scope behaves;
- whether it performs external IO;
- which failures the caller can meaningfully recover from.

The TypeScript method alone is not the whole interface.

### Pattern C: compose real peers in a named workflow

Keep a workflow above capabilities when the outcome really coordinates separate owners: Workspace provisioning with Session selection; provider imports with local Project creation and source-identity linking; future exports involving Time Tracking and an external provider.

Such a workflow owns **the combined outcome**, not every participating capability's policy. It invokes owning operations and keeps its own relationship state private.

Use an outer `Transaction.run` only when participating database adapters share the same transaction context and database resource. A dependency graph and an Effect type do not establish cross-database atomicity. Do not generalize today's transaction promise to future network-separated modules.

Do not move every routine update into `runtime-server/src/operations`. Shared load-decide-write behavior must remain reusable at the future runtime seam.

### Pattern D: deepen an artificially split decision

If A must understand B's policy and B must understand A's authorization, consider whether they are pieces of one module. Introducing two consumer-owned ports can remove an import cycle while leaving a behavioral cycle intact.

Invitation-backed admission is a strong candidate: the invitation's meaning is an offer of membership, its accepted transition and the admission must agree, and the recipient does not yet have Workspace authority.

The proposed Workspace Access module gives `acceptInvitation(id)` depth: it hides identity verification, invitation validity, membership preservation, persistence order, and atomicity behind one action.

### Pattern E: separate external consequences

Email delivery is not part of a database rollback guarantee. A successful state mutation and a successful notification are different outcomes.

Today's best-effort behavior is a valid product choice if explicitly understood. It is not a reliable-delivery protocol. A future durable invitation notification would be recorded in the transaction and delivered separately through an outbox adapter, with defined retry and duplicate handling.

Do not adopt an event bus just to replace an in-process function call. Events are appropriate when consumers can react independently and the required delay, recovery, ordering, and delivery semantics are defined.

## 4. Proposed Workspace Access shape

This is a logical module and ownership proposal, not a requirement to rename or move all entity folders.

### Own behavior, not every Workspace-related concern

Workspace Access would own:

- offers to join, replacement, cancellation, and acceptance;
- reasons for membership admission and the role assigned by each reason;
- membership identity and uniqueness during admission;
- preserving existing membership and role on acceptance;
- admission transaction/concurrency semantics;
- invitation management and recipient authority checks.

Workspace metadata remains owned by Workspace operations. Global identity and email verification facts remain owned by identity. Time Tracking remains owned by Time Tracking. Username-only `updateSelf` can remain the existing shared membership-profile operation.

This deliberately distinguishes **membership admission/authority** from **membership self-profile editing**. The current username adapter writes only `username`; it does not overwrite role or User identity. If future patches can change role, User identity, or membership lifecycle, this separation must be revisited rather than widening that Patch casually.

Future removal and role-change rules are not determined by this proposal. Last-Owner behavior and retention/access to a removed person's Time Entries require product decisions before implementation.

### Keep authority facets separate

```ts
// Semantic sketch: omitted Effect declarations and exact existing error names.
interface WorkspaceAccessManagement {
  invite(input: {
    id: WorkspaceInvitationId;
    email: EmailAddress;
  }): Effect<WorkspaceInvitation, ManagementError>;
  cancel(id: WorkspaceInvitationId): Effect<void, CancellationError>;
}

interface WorkspaceAccessRecipient {
  accept(
    id: WorkspaceInvitationId
  ): Effect<WorkspaceDestination, AcceptanceError>;
}
```

Management captures the trusted Workspace and Session actors; recipient execution captures the Session actor only. These are separately named modules/facets following the existing convention. Queries remain independently shaped for their callers, not added to a command repository for UI convenience.

Neither interface accepts caller-controlled User ID, Workspace role, authority flags, or a fabricated Workspace actor. The target Workspace for acceptance comes from the persisted, validated invitation.

These interfaces closely resemble the current ones. The important change is inside: membership admission becomes a private part of the policy owner, not a public repository-based collaboration protocol.

### Make rule ownership concrete

| Rule or behavior | Owner |
| --- | --- |
| Whether this Session User has a verified matching email | Access decision using identity-owned current facts |
| Whether this invitation is redeemable | Workspace Access |
| Role permitted by invitation versus bootstrap | Workspace Access's purpose-specific admission paths |
| Preserve an existing membership/role on acceptance | Workspace Access |
| Member ID/default username materialization during admission | Private admission implementation using shared schemas |
| Workspace slug restrictions and metadata validation | Workspace creation/metadata behavior, not invitation policy |
| Session preference update | Identity-owned behavior, coordinated by provisioning |
| Whether an archived Activity may be newly assigned to a Time Entry | Time Tracking, using Activity facts |
| Whether a Client may be newly assigned to a Project | Project, using Client facts |

The last two examples matter: do not centralize every rule merely because it mentions another entity. The owner is the behavior whose correctness the rule defines.

### Treat bootstrap as its own privileged protocol

Creating an initial Owner and accepting an invitation are different reasons to admit a User. Do not collapse them into a role parameter on a generic public creation method.

The existing session-authorized `WorkspaceCreationOperations.createWorkspace` can remain the public provisioning action. Its implementation must insert a genuinely new Workspace and establish its first Owner atomically. A duplicate Workspace ID must not be treated as proof of a newly created Workspace.

Two coherent placements exist:

1. Place the admission part of provisioning inside Workspace Access's private implementation/composition, while calling Workspace-owned creation behavior and identity-owned Session behavior.
2. Keep the named provisioning workflow above those owners, with a narrowly restricted bootstrap admission hook that is not exported as an ordinary capability operation.

Prefer the first where it removes public privilege plumbing without moving metadata policy. The second is acceptable if provisioning develops substantial independent behavior. In either case, the private hook is trusted privileged code: access to it is not cryptographically enforced merely because TypeScript gives its result a brand.

Do not implement the first by having Access call the unchanged provisioning coordinator while that coordinator calls back into Access. Keep the public provisioning action, but relocate its complete implementation into the logical admission module, reusing Workspace schemas and creation policy privately. Workspace metadata updates remain separate. This requires an explicit ownership decision; it is not solved by adding a forwarding `WorkspaceOperations.create` method.

If strict public separation of provisioning and admission is required, explicitly decide how fresh-Workspace evidence is produced, validated, and kept within the atomic scope. An arbitrary `Workspace` value, an empty membership list, or `SessionActor` alone is not proof that the caller may become Owner of an existing Workspace.

### Keep the dependency direction intelligible

Conceptually:

- Workspace Access consumes identity and Workspace facts/behavior.
- Workspace Access keeps invitation and admission persistence internal.
- Shared membership-profile operations do not depend on invitation execution.
- Workspace metadata operations do not depend back on invitation management.
- Time Tracking receives a trusted Workspace actor and does not import the admission workflow.
- Runtime composition supplies SQL, time, actor context, and mail adapters.

The operation is deep if removing it would force callers to reconstruct the access-grant protocol. An adapter which only renames `members.insert` to `members.create` is not that operation.

## 5. Authority: identity is not permission, and provenance is not evidence

`SessionActor` establishes the authenticated person. `WorkspaceActor` establishes a trusted membership and Workspace role. The two must not be substituted for one another.

Acceptance relies on another admission basis: database-verified email ownership plus an applicable invitation. The operation must evaluate that basis without temporarily pretending the recipient is a Workspace Owner or Admin.

Keep the current useful choice to reload verified identity facts instead of trusting an email supplied in the request or extending a Command with authority fields.

Request-time manager authority is a separate guarantee from transaction-time revocation. The current operation trusts the role in its resolved `WorkspaceActor`; this proposal does not claim to continuously refresh it. If immediate role/membership revocation during an in-flight request is required, explicitly decide and implement the corresponding authoritative recheck/serialization semantics.

If separate modules pass an authorization result, distinguish three things:

- A DTO saying `authorized: true` is a claim.
- A privately constructed in-process value can constrain accidental misuse by trusted application code.
- A publicly callable security-sensitive operation must validate the evidence it actually relies on, including freshness when concurrent mutation matters.

Brands and hidden constructors can improve local discipline. They do not automatically prevent stale authorization, cross-transaction reuse, or deliberate casts. Signed tokens are unnecessary for in-process collaboration unless the trust model genuinely requires them.

### Capture actor context consistently

Most relevant operations and repositories capture actors during Layer construction. The recipient and management operations already follow that approach. Workspace creation currently reads `SessionActor` at method execution instead.

Both styles can work, but a caller must not need to guess which one it is using. For request-bound operations, prefer construction with fixed trusted authority and an environment-free operation method; rebuild the graph for each invocation. Keep application-scoped infrastructure independent of those actors.

Changing `WorkspaceActor` around an already-built operation does not change the actor captured by its repositories. Moving recipient graph construction out of the RPC file must preserve fresh local Layer acquisition, not accidentally turn it into an application singleton.

## 6. Atomicity, concurrency, and external effects are separate contracts

### What is already established

The [kernel Transaction contract](../../packages/kernel/src/transaction.ts) says nested work participates in an outer atomic scope. The [invitation tests](../../packages/runtime-server/tests/workspace-invitation/lifecycle.test.ts) include rollback when membership insertion succeeds but acceptance persistence fails.

The schema enforces [one pending invitation per Workspace/email](../../packages/db/src/schema/workspace-invitation.ts) and [one membership per Workspace/User](../../packages/db/src/schema/workspace-member.ts).

Those guarantees are useful, but uniqueness is not a complete transition protocol.

### The concurrency gap to make explicit

Invitation reads are not currently locked. [Repository `setStatus`](../../packages/runtime-server/src/modules/workspace-invitation/workspace-invitation-repository.ts) updates by invitation and Workspace IDs, without an expected previous status predicate.

A possible Read Committed interleaving is:

1. Acceptance and cancellation both read `pending`.
2. Acceptance creates membership and commits `accepted`.
3. Cancellation performs its already-authorized unconditional update and commits `cancelled`.

Both can report success, and the stored invitation can be cancelled while the admitted membership remains. This is a code-derived possible interleaving, **not an executed concurrent reproduction**. It is not prevented by uniqueness constraints. Concurrency hardening is currently documented as deferred; this note does not silently change that policy.

If the product wants one serialized outcome, specify it before choosing the adapter technique:

- Acceptance versus cancellation: one winner; the loser observes that result and returns the appropriate domain outcome.
- Repeated acceptance: preserves membership identity and existing role.
- Replacement versus acceptance: define whether acceptance of the old offer can win and what happens to the replacement.
- Concurrent admission of the same User: one membership, with a defined outcome rather than an incidental generic SQL failure.

A conditional transition can prevent a stale status overwrite, provided a failed transition escapes and rolls back preceding admission work. It does not by itself serialize the absence of a pending invitation or membership during replacement. A coherent lock or serializable strategy must cover every competing path and use consistent ordering.

A coarse Workspace-level lock is one possible initial adapter strategy, not a settled recommendation. It is easier to reason about but can serialize unrelated emails. A finer admission-key strategy needs a stable key even when no invitation/member row exists. Serializable transactions require a deliberate retry policy for the whole transaction body.

Keep such mechanisms behind runtime adapters. A shared workflow may demand a semantic admission scope; it should not import SQL lock syntax. Do not expand the generic kernel Transaction into a universal locking framework before a real shared consumer needs that contract.

### The nested-email trap

[Invitation management](../../packages/runtime-server/src/modules/workspace-invitation/workspace-invitation-management-operations.ts) sends mail after its own `transaction.run`. In the current top-level RPC usage, that is after its database transaction. If the operation is later called inside an outer transaction, its return from `run` is not an outermost commit.

Therefore `transaction.run(mutation); sendMail()` is not a generally composable post-commit guarantee.

For current best-effort behavior, keep mail in a terminal server execution wrapper which owns the outermost commit, while the transactional implementation returns a private delivery intent. Document that the terminal delivery wrapper is not an inner transactional operation. Do not move business policy into RPC mapping.

The wrapper must not merely assume it is outermost. If other server callers can invoke it, reject an ambient transaction or use a genuinely outer-commit-aware mechanism. How to enforce that in the runtime is implementation work, not a facility this research claims already exists. An ordinary Effect scope finalizer is not a commit callback.

If guaranteed eventual delivery becomes necessary, record an outbox item alongside the invitation mutation and let a separate adapter deliver it. That still needs duplicate handling, retry limits, observability, and a policy for replaced/cancelled invitation messages. It does not magically provide exactly-once email delivery.

## 7. Runtime assembly should hide collaboration plumbing

The [recipient RPC file](../../apps/backend/src/rpc/workspace-invitation-recipient.ts) currently assembles five repository adapters plus the operation/query Layers. The [Workspace execution Layer](../../packages/runtime-server/src/workspace-execution-layer.ts) centrally hides comparable dependencies for ordinary Workspace requests.

Export a recipient execution/composition entry point from runtime-server if this design is implemented. Backend handlers should know how to select the correct authority scope, decode/materialize Commands, invoke the action, and map errors—not which private repository is used to grant membership.

This does not mean creating a new `SessionExecutionLayer` containing every session-authorized operation. Prefer a focused graph for recipient execution unless multiple workflows genuinely share the same authority and lifetime.

Keep three lifetimes distinct:

- invocation/application infrastructure, according to the Bun/Worker deployment;
- freshly constructed actor-bound execution;
- the transaction context shared by participating adapters.

Composition hides implementation knowledge; it must not hide a business decision or invent authority.

## 8. Port ownership without port proliferation

Use provider-owned public operations when callers need stable behavior that the provider owns. Use consumer-owned ports when a consumer needs a distinct external capability or representation and an adapter genuinely translates it.

Useful examples include the existing provider and mail adapters, or a future authoritative identity-fact interface with several actual consumers. A two-line adapter between `ensureMember` and `insertMember`, while leaving all admission policy in callers, provides little leverage.

Before introducing a port, ask:

1. What decision does this module own?
2. What implementation knowledge will disappear from callers?
3. What actually varies across the seam?
4. What guarantees can both production and test adapters uphold?
5. Is this hiding a circular policy dependency rather than resolving it?

The preserved client-runtime seam is an explicit project exception to requiring a second shipping runtime. Keep that justified seam; do not use it to justify making server-only invitation admission optimistically executable.

## 9. Future client execution remains intact

Keep shared Project, Client, Activity, Time Tracking, Workspace rename, and membership-profile workflows in capability modules with environment-agnostic ports. Server-only admission and verified-email checks do not move into browser execution.

A client may eventually predict a Time Entry write. It cannot establish authoritative membership by predicting acceptance. UI feedback and authoritative admission are different responsibilities.

If later prediction includes admission-related UI, apply ADR-0003's re-entry decisions first. This proposal neither creates a queue nor chooses synchronization/reconciliation semantics.

## 10. Verification at the useful seam

The existing lifecycle suite is a strong starting point: verified recipient checks, cross-Workspace management restrictions, sequential replacement/reacceptance, preserved roles, and membership/acceptance rollback belong at the public operation interface.

If ownership changes, preserve those behavior tests through the new interface. Avoid adding tests which merely assert that an operation called an intermediate operation rather than a repository.

Use the existing PGlite harness for entity/persistence/rollback behavior. Mail remains a substituted external adapter. Use targeted native PostgreSQL concurrency tests if lock, isolation, or pool interaction becomes the subject; sequential PGlite tests are not evidence of those guarantees.

Substantial admission/security/concurrency changes justify lasting coverage under the repository's test policy. A folder move or composition cleanup alone does not justify a new test infrastructure.

Verification during this investigation: `vp run @recount/runtime-server#test tests/workspace-invitation/lifecycle.test.ts` passed all **8 tests**. This verifies the tested current sequential/rollback behavior, not the hypothetical concurrent interleavings or any proposed architecture.

## 11. Suggested decision and implementation sequence

This is a sequence of possible follow-up work, not authorization to perform it.

1. Decide whether invitations and admission form one policy owner. The default recommendation here is yes, as Workspace Access.
2. Decide bootstrap's privileged placement and whether the public provisioning action hides it completely.
3. Write down operation semantics: actor scope, derived target scope, admitted role, existing-membership behavior, atomicity, concurrency outcomes, and external effects.
4. Consolidate admission implementation and recipient runtime assembly for one vertical slice. Keep protocol and UI behavior stable unless a separately chosen product change requires otherwise.
5. Reuse existing lifecycle tests at the public interface. Add concurrent tests only with the corresponding concurrency decision/implementation.
6. Apply read-only fact-interface narrowing selectively where callers actually receive unnecessary write authority. Do not mass-produce new services across the repository.
7. Update the architecture guide and an ADR only after accepting the ownership change. Research remains evidence, not policy.

Recount is pre-release: implementation can make a clean replacement without compatibility aliases. There is no need for a sprawling migration or dual execution path just to preserve an internal service name.

## 12. Things not to adopt by default

- A universal command bus or mediator.
- Events for immediate membership admission.
- A capability/service per persisted entity by rule.
- One application workflow per trivial write.
- Public privileged membership insertion disguised as `create`.
- `authorized`, `skipPolicy`, or `asAdmin` flags.
- A generic authorization-proof framework in kernel.
- Whole-repository consumer-port adapters around identical interfaces.
- SQL inside shared capability operations.
- A browser invitation executor or new retry/reconciliation protocol.
- Durable mail delivery without an explicit delivery requirement.

## 13. The questions worth discussing next

**1. Do invitations and membership admission describe one access lifecycle in the product, or do you expect several independently owned admission systems soon?** Multiple entry paths do not automatically mean multiple owners; invite, bootstrap, SSO, and approval can still be reasons within one admission module. Independent teams, data ownership, or lifecycle rules would make separate protocols more compelling.

**2. What should users observe when acceptance races cancellation or replacement?** The answer determines the required interface guarantee. The database technique follows that decision, not the other way around.

**3. Is an invitation considered successfully sent when its link is stored, or must successful invitation creation guarantee eventual notification?** Current behavior promises the first. The second requires delivery state/recovery, not just a better `catch` block.

The intended outcome is fewer places where a maintainer must understand the admission protocol—not merely fewer import statements.
