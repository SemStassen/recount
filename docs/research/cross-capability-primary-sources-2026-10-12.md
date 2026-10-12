# Cross-capability collaboration: primary-source evidence

Date: 2026-10-12. **Research and proposals, not implementation policy.**

Question: what architectural choices are supported by primary evidence when Workspace invitation acceptance writes membership, Workspace bootstrap also creates membership, and reusable capability operations must preserve authorization and atomicity?

## Summary

- Public owning operations and application-level coordination are compatible: the coordinator chooses the use-case sequence; owning operations hide write rules. Neither implies an event bus.
- A package, capability, bounded context, aggregate, and transaction are different boundaries. Their alignment is a modeling decision, not a consequence of folder names.
- Membership admission needs authority appropriate to its purpose. A recipient cannot be required to possess the Workspace membership they are accepting, and internal provenance alone cannot grant permission.
- Atomic rollback, uniqueness, and serialization solve different problems. Current invitation uniqueness does not prevent every stale-state transition.
- Code after a nested transaction is not necessarily after commit. Durable email delivery requires a durable intention recorded in the business transaction plus a separately recoverable delivery mechanism.
- Effect facts below come from **installed 4.0.2**, not v3 documentation, v4 beta assumptions, or unverified upstream main.

Labels: **Fact** = inspected source/code behavior; **Interpretation** = application of that evidence to Recount; **Proposal** = an unresolved strategy; **Assumption** = a condition requiring confirmation. Architectural advice is evidence of its author's position, not a universal theorem.

## Recount baseline inspected

The working tree contains ongoing invitation changes. These observations describe that inspected tree, not necessarily committed history. No existing changes were modified.

- [AGENTS.md](../../AGENTS.md), [CONTEXT.md](../../CONTEXT.md), [architecture](../module-and-runtime-architecture.md), [ADR-0008](../adr/0008-authoritative-capability-operations.md), [documentation maintenance](../documentation.md), and [research README](README.md) were read first.
- **Fact:** ADR-0008 says owning operations enforce capability authorization, invariants, reference checks and writes; cross-capability writes use owning operations; bidirectional coordination belongs above capabilities. The architecture also documents invitation/bootstrap direct membership insertion. This is an explicit seam to reconcile, not evidence that either document silently overrides the other.
- **Fact:** [recipient operations](../../packages/runtime-server/src/modules/workspace-invitation/workspace-invitation-recipient-operations.ts) capture `SessionActor` at service construction. Acceptance checks database User/email verification and invitation email, then status/expiry, membership existence, membership insert, and invitation acceptance in one `Transaction.run`. Existing membership retains its role; accepted-plus-existing membership returns success.
- **Fact:** [management operations](../../packages/runtime-server/src/modules/workspace-invitation/workspace-invitation-management-operations.ts) capture `WorkspaceActor` and `SessionActor`, require Owner/Admin, cancel old pending links and insert a new invitation transactionally. Email is attempted after that `Transaction.run`, with delivery failures logged.
- **Fact:** [Workspace creation](../../packages/runtime-server/src/modules/workspace/workspace-creation-operations.ts) coordinates Workspace insert, Owner membership insert and last-active-Workspace update in one transaction. It reads `SessionActor` during the operation rather than capturing it during service construction.
- **Original observation:** membership construction derived the current User and username, accepted a role, and constructed an entity; authorization and persistence belonged to the calling workflow. This helper has since been replaced by [creation operations](../../packages/runtime-server/src/modules/workspace-member/workspace-member-creation-operations.ts), which receives explicit inputs and owns construction and persistence. The calling workflow still authorizes admission.
- **Fact:** [membership creation repository](../../packages/runtime-server/src/modules/workspace-member/workspace-member-creation-repository.ts) is an insert adapter accepting explicit Workspace/entity values, not an admission policy. Its conflict handling targets membership **ID**, not `(workspaceId, userId)`.
- **Fact:** [invitation persistence](../../packages/runtime-server/src/modules/workspace-invitation/workspace-invitation-repository.ts) reads without an explicit row lock. `setStatus` predicates only on invitation ID and Workspace ID, not expected status/version, and does not report whether a transition won.
- **Fact:** [invitation schema](../../packages/db/src/schema/workspace-invitation.ts) enforces one `pending` row per Workspace/email through a partial unique index; [membership schema](../../packages/db/src/schema/workspace-member.ts) enforces one membership per Workspace/User. Neither constraint expresses cancellation/acceptance ordering.
- **Fact:** [transaction adapter](../../packages/db/src/client.ts) delegates to Drizzle's Effect PostgreSQL transaction wrapper without specifying isolation. Installed Drizzle `effect-postgres/session.js:25–37` delegates to the SQL client's `withTransaction`; queries use that same client. No deployed database isolation setting was inspected.
- **Fact:** [package.json](../../package.json), `bun.lock`, and installed `effect/package.json` identify `effect`, `@effect/sql-pg`, and `@effect/sql-pglite` as **4.0.2**. Drizzle is `1.0.0-rc.5-5935859`, with a local import-path patch; conclusions use the installed code.

## Primary-source register (15 sources)

### S1 — Eric Evans, _Domain-Driven Design Reference_ (2015)

[Author-published PDF](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf), printed pp. vi, 2, 10, 14–18, 27, 29, 48. Downloaded and read directly.

**Verified position:** a bounded context defines where a model applies. Modules contain cohesive concepts and are also called packages. Aggregates define invariant/consistency boundaries; the reference recommends synchronous consistency within and asynchronous updates across aggregates. Domain services express significant processes not naturally owned by an entity/value. Layering isolates domain expression from UI, infrastructure, and non-business application tasks.

**Caveat:** this is a condensed pattern reference, not a TypeScript package prescription. Its aggregate guidance is strong; it cannot honestly be cited as blanket endorsement of arbitrary multi-aggregate transactions. “Evolving Order” also warns against unnatural architectural constraints and seeks a minimal structure addressing emerged problems.

**Interpretation:** decide whether Workspace, membership and invitation are modules within one model or distinct contexts before importing cross-context integration rules. Repeated admission coordination may reveal a cohesive concept, but does not prove an all-Workspace aggregate.

### S2 — Martin Fowler, _Bounded Context_ (2014)

[Original article](https://martinfowler.com/bliki/BoundedContext.html).

**Verified position:** bounded contexts allow internally unified models with explicit interrelationships; common concepts can have different meanings/models. Culture and representation can establish boundaries.

**Caveat:** Fowler explains Evans's strategic pattern; this is not Evans's original book and says nothing about mandatory process/database separation.

**Interpretation:** separate `workspace-invitation` and `workspace-member` entry points do not, by themselves, establish distinct bounded contexts or prohibit shared SQL atomicity.

### S3 — Randy Stafford, _Service Layer_, in Fowler's PoEAA catalog (2003)

[Original catalog entry](https://martinfowler.com/eaaCatalog/serviceLayer.html).

**Verified position:** a Service Layer establishes application operations, controls transactions, and coordinates responses shared by UI, loaders and integration gateways.

**Caveat:** the page is credited to **Randy Stafford**, not solely Fowler, and is a short excerpt. “Multiple resources” is not a guarantee that independent resource managers share one local SQL transaction.

**Interpretation:** a server-owned invitation acceptance coordinator can establish the outer transaction and invoke owning operations without putting membership rules in transport handlers.

### S4 — John Ousterhout, Stanford CS190 _Modular Design_ (2018)

[Author's course notes](https://web.stanford.edu/~ouster/cgi-bin/cs190-winter18/lecture.php?topic=modularDesign).

**Verified position:** modules are not completely independent; deep interfaces hide substantial implementation knowledge. Informal interface contracts include behavior, side effects and usage constraints. Temporal decomposition and pass-through methods are warning signs; somewhat generic interfaces should cover current needs without speculative features.

**Caveat:** qualitative design guidance, not a security/transaction proof or empirical comparison of invitation architectures. “Deep” does not mean “one giant service.”

**Interpretation:** replacing `insert` with `create` that simply forwards identical arguments adds little. An admission operation earns its interface by hiding actual membership defaults, role/identity restrictions, duplicate behavior, and persistence guarantees.

### S5 — Vaughn Vernon, _Effective Aggregate Design, Part I_ (2011)

[Author's essay, DDD Community PDF](https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_1.pdf), especially pp. 2–6. Downloaded and read directly.

**Verified position:** model true invariants rather than compositional convenience. His large Product aggregate causes unrelated updates to conflict; the revised example has an application service load Product, construct a separate BacklogItem, and persist it. One modified aggregate per transaction is described as a rule of thumb/goal in most cases; cross-aggregate use cases deserve scrutiny and may reveal a missing concept or acceptable eventual consistency.

**Caveat:** Java/Hibernate and optimistic-version examples; their contention/performance properties do not automatically describe Recount's row-oriented operations. The essay does not declare every cross-module SQL write invalid.

**Interpretation:** require a stated reason for atomic membership-plus-invitation status, but do not merge all Workspace data merely because acceptance crosses two files/modules.

### S6 — Martin Fowler, _Role Interface_ (2006)

[Original article](https://martinfowler.com/bliki/RoleInterface.html).

**Verified position:** derive a role interface from a particular supplier/consumer interaction rather than mirroring every public provider method. A provider may implement several roles; this improves clarity/substitutability but costs design effort and sensitivity to consumers.

**Caveat:** consumer-shaped does **not** establish a universal rule about which package must own every interface/token. Narrowness does not establish permission or database transaction participation.

**Interpretation:** a consumer-owned `MembershipAdmission` port can suit an independently reusable workflow; a provider-owned public membership operation can suit several consumers sharing stable semantics. An adapter can connect both without duplicating policy.

### S7 — Norm Hardy, _The Confused Deputy_ (1988)

[Original text reproduced by MIT's security course](https://css.csail.mit.edu/6.858/2012/readings/confused-deputy.html); [publication DOI](https://doi.org/10.1145/54289.871709).

**Verified argument:** a deputy combining caller authority and its own authority can apply the wrong one to a caller-selected target. Hardy's capability solution binds identification and authorization and requires the deputy to designate the relevant authority explicitly.

**Caveat:** this is the author's operating-system example, hosted as a reproduction, not a Recount exploit report. An Effect Context service or TypeScript branded value is not automatically an unforgeable object capability.

**Interpretation:** `origin: "invitation"`, a constructed entity, or “internal call” is not admission authority. Separate the authenticated recipient identity from the narrowly authorized grant to one Workspace with one role.

### S8 — PostgreSQL 18, _Transaction Isolation_

[Official versioned manual](https://www.postgresql.org/docs/18/transaction-iso.html), §§13.2.1–13.2.3.

**Verified semantics:** Read Committed is PostgreSQL's default and normally takes a snapshot per statement. An UPDATE waiting on a concurrent updater re-evaluates its WHERE predicate against the updated row. Repeatable Read still permits serialization anomalies. Serializable ensures a serial-equivalent outcome for committed transactions but can abort; applications must retry whole transactions. Unique violations can still occur with overlapping Serializable transactions under the documented conditions.

**Caveat:** PostgreSQL server configuration may override the default; no production setting was queried. Atomic transactions alone do not imply Serializable. PGlite tests are not a complete substitute for multi-connection PostgreSQL contention evidence.

### S9 — PostgreSQL 18, _Constraints_

[Official manual](https://www.postgresql.org/docs/18/ddl-constraints.html), §§5.5.1, 5.5.3, 5.5.5.

**Verified semantics:** uniqueness restricts equal key combinations; a partial unique index restricts a subset of rows. Foreign keys provide referential integrity. CHECK cannot safely enforce arbitrary cross-row/table conditions.

**Caveat:** these mechanisms constrain persisted states, not the business meaning/order of every read-decide-write sequence; conflict recovery and idempotency remain application choices.

**Interpretation:** keep uniqueness as a backstop whatever concurrency strategy is chosen. It cannot prove an invitation was still pending when membership was granted.

### S10 — PostgreSQL 18, _Explicit Locking_

[Official manual](https://www.postgresql.org/docs/18/explicit-locking.html), §§13.3.2, 13.3.4, 13.3.5.

**Verified semantics:** row locks block conflicting writers/lockers, not ordinary reads, and normally last to transaction end. Consistent acquisition order reduces deadlocks. Transaction-level advisory locks release at transaction end; advisory locking depends on applications following the protocol.

**Caveat:** locking an invitation row cannot lock a not-yet-existing replacement row or membership. Workspace/key-level locking only coordinates participating paths; it is not a replacement for constraints.

**Interpretation:** a shared Workspace-row or Workspace/email-key lock is an option for replacement/acceptance/cancellation, but scope and ordering must be justified; serializing unrelated Workspace activity is a real tradeoff.

### S11 — Spring Modulith 2.1.1, _Fundamentals_

[Official docs](https://docs.spring.io/spring-modulith/reference/fundamentals.html), retrieved version 2.1.1; [versioned source](https://github.com/spring-projects/spring-modulith/blob/2.1.1/src/docs/antora/modules/ROOT/pages/fundamentals.adoc).

**Verified framework model:** modules have provided APIs (beans/events), hidden internals and required interfaces. Named interfaces and explicit allowed dependencies refine the exposed surface. The docs acknowledge Java public visibility alone does not prevent internal access.

**Caveat:** concrete Java/Spring comparison, not a framework recommendation or proof that package exports mechanically enforce Recount's rules.

**Interpretation:** exposing a membership operation while keeping its write repository private is a recognizable modular-monolith design. Direct public API dependencies are supported; events are not the only possible interface.

### S12 — Spring Modulith 2.1.1, _Working with Application Events_

[Official docs](https://docs.spring.io/spring-modulith/reference/events.html); [versioned source](https://github.com/spring-projects/spring-modulith/blob/2.1.1/src/docs/antora/modules/ROOT/pages/events.adoc).

**Verified framework behavior/advice:** docs favor events for decoupling. Default synchronous listeners retain the originating transaction's all-or-nothing semantics and widen its failure boundary. Async transactional listeners separate execution but risk loss; the publication registry stores listener publication entries in the original transaction and tracks completion/republication.

**Caveat:** “events” alone does not mean asynchronous, durable, post-commit or independent. The 2.1 docs explicitly distinguish native externalization from advanced outbox implementations and note missing features. Resubmission/staleness behavior requires configuration/policies.

**Interpretation:** use this comparison to specify guarantees, not to mandate Spring-style events. Membership admission is not obviously secondary work whose failure may be ignored after acceptance.

### S13 — Chris Richardson, _Transactional Outbox_

[Author's pattern description](https://microservices.io/patterns/data/transactional-outbox.html).

**Verified pattern:** record business state and a message in one database transaction; a separate relay publishes it. Sending during a transaction risks publishing rolled-back work; sending only after commit risks a crash before send. Relay crash after send/before recording completion can cause duplicates, requiring idempotency. Ordering is an explicit requirement, not an incidental property.

**Caveat:** the article is about service/broker messaging. Applying the same durable-intention principle to email is an interpretation. “Guaranteed” delivery assumes a functioning/recovering relay and downstream system, not unconditional eventual delivery or exactly-once email.

**Interpretation:** a dedicated invitation-delivery table/worker can implement this without CQRS, event sourcing, a general event bus, or a broker. Provider acceptance is not proof the human received/read email.

### S14 — Effect 4.0.2, Context provisioning and Layer implementation

[Versioned package reference](https://www.npmjs.com/package/effect/v/4.0.2). Primary evidence is the installed published source: `node_modules/effect/src/Effect.ts:11787–11826`, `src/internal/layer.ts:8–22`, and `src/Layer.ts` (`MemoMap`, `effect`, `fresh`). No remote main/tag equivalence is assumed.

**Verified behavior:** `Effect.provide(..., { local: true })` builds with a new memo map in the provision scope; default provisioning uses `Layer.buildWithScope`. `Layer.fresh` builds using a fresh memo map. Layers construct services and manage resource scope; memoization shares layer construction within the applicable map.

**Interpretation:** when a constructor reads `SessionActor` and returns closures, those closures retain that captured actor. Providing another actor only at method execution does not change an already captured value. The recipient RPC's [local provision](../../apps/backend/src/rpc/workspace-invitation-recipient.ts) is therefore meaningful; actor-bound operations must not be reused through application-level memoization across recipients.

**Caveat:** lifecycle scope, authority scope and transaction scope are different. Layers need not capture actors: Workspace creation currently reads one during execution. Both patterns need explicit composition contracts; an environment-free method type is not proof its captured authority is safe to share.

### S15 — Effect 4.0.2, SQL transaction source

[Same versioned package](https://www.npmjs.com/package/effect/v/4.0.2). Primary evidence: installed `node_modules/effect/src/sql/SqlClient.ts:178–218, 362–465, 479–508`; traced through installed Drizzle and Recount's transaction adapter above.

**Verified behavior:** the SQL client consults its transaction Context service for an active connection/depth. At depth zero it begins/commits/rolls back; at nested depth it creates a savepoint, rolls back to that savepoint on failure, and optionally releases it. Successful nested work does not issue COMMIT. An escaping failure reaches the outer rollback; a caught nested failure can permit the outer transaction to continue.

**Verified limit:** SQL control failures in this implementation pass through `Effect.orDie`, including commit. Do not infer that every commit failure appears in Recount's declared typed `TransactionError` merely because the outer adapter uses `mapError`.

**Caveat:** SQL is marked unstable in this package despite the stable package version. Participation requires the same client/transaction key and active context; it does not automatically include another pool, Better Auth, detached work, another database or provider IO. No general after-commit registration hook was established from this inspected wrapper.

## Synthesis: choices and Recount-specific implications

### 1. Coordinate the use case without making every caller a membership expert

**Proposal A — owning membership admission operations:** introduce meaningful admission responsibilities on the membership owner, reused by Workspace bootstrap and invitation acceptance. The outer workflow owns use-case sequencing and atomic scope; membership owns construction, role/identity restrictions and duplicate semantics. Invitations retain offer-state/recipient eligibility policy. Dependencies can remain one-way where facts suffice, or a runtime coordinator can sit above both owners. [S3–S6, S11]

**Proposal B — a cohesive access/admission module:** if invitation, role grants and membership lifecycle cannot be reasoned about independently, keep separate entities/aggregates but move their admission collaboration into one owner. This is not a proposal to include Projects, Time Tracking or all tenant data. It requires an explicit ownership decision, not a folder rename. [S1, S4, S5]

**Proposal C — consumer-owned port:** let an invitation/application workflow require a narrow admission contract, implemented by an adapter to owning membership operations. Useful if provider shape differs or a reusable runtime seam is intended. Adds an adapter/interface to maintain; do not introduce it solely to obscure a dependency or relocate raw insert access. [S6, S11]

**Alternative — retain coordinator-owned inserts:** feasible as a deliberate small-model tradeoff where workflows own all grant rules and membership is only persistence. It preserves simplicity but duplicates/exports knowledge and does not fit ADR-0008's general cross-write rule without an explicit clarification. Renaming a repository operation would not resolve ownership. [S3–S5]

**Evidence limit:** none of these authors determine which owner Recount should choose. Compare what each hides and who changes when a membership rule changes, not class counts or universal “no cross-module transaction” slogans.

### 2. Admission authority is purpose-specific

**Proposal:** describe trusted authority for each path before fixing signatures. A generic create accepting arbitrary User/Workspace/role under ambient server privilege is the risky baseline, not the inevitable implementation. [S7]

| Path | Authority to establish | Restriction to preserve |
| --- | --- | --- |
| Workspace bootstrap | Authenticated Session plus successful new-Workspace creation | Current User only, new Workspace only, initial Owner |
| Invitation acceptance | Current verified User plus valid matching pending offer | Offer's Workspace, current User, Member only; existing role unchanged |
| Future manager grant | Verified Workspace actor and action-specific role policy | Authorized target and allowed role; not merely “internal” |
| Future background sync | Explicit system/delegated authority | Defined resources/actions and revocation, not a fabricated human actor |

An admission owner might validate evidence itself, accept a narrowly minted grant from a trusted coordinator, or expose separate purpose-specific methods. These are alternatives. Proof objects must have a trusted minting/validation path and be bound to target, action and lifetime; ordinary TS branding is only an authoring aid. Stale evidence still needs transaction/concurrency treatment. [S7–S10]

**Interpretation:** do not reuse an Owner/Admin-only member-management action for invitees or bootstrap, and do not bypass it with `skipAuthorization`. Reuse the relevant invariant-owning behavior with an authority model suitable for that action; actor identity and delegation evidence serve different purposes.

### 3. Choose concurrency by invariant, separately from module placement

**Derived risk, not a reproduced failure:** under Read Committed, acceptance and cancellation can both read `pending`; cancellation can commit; acceptance's later unconditional `setStatus` can overwrite `cancelled` with `accepted` and commit membership. The existing unique indexes need not reject either write. This follows from the inspected WHERE predicate and PostgreSQL semantics, assuming no external lock/isolation override. [S8, S9]

| Strategy | What it buys | What remains to specify |
| --- | --- | --- |
| Constraints plus documented conflicts | Cheap cardinality protection and atomic rollback | Stale-state transition races remain unless independently guarded |
| Conditional status/version transition with checked result | Prevents overwriting a no-longer-pending offer; failed transition can roll back membership | Reconcile loser, expiry predicate, replacement and absent-row races |
| Shared row/key lock protocol | Serializes participating conflicting workflows | Lock target, all participating paths, acquisition order and deadlocks |
| Serializable outer transaction | Rejects non-serializable committed outcomes | Whole-workflow retries, typed/defect error handling, stable IDs and no pre-commit provider IO |

**Proposal:** name the invariant and winning/losing response for accept/cancel, accept/replace and accept/accept. Then choose the smallest adequate protocol; keep constraints in every strategy. Sequential idempotency is not concurrent reconciliation, and switching isolation does not by itself implement retries. [S8–S10, S15]

### 4. Separate after-inner-success, after-outer-commit, and durable delivery

**Fact/interpretation:** current management email follows its own transaction wrapper. When called at the outermost SQL boundary, that places it after a successful COMMIT. If a future workflow encloses `invite` in another transaction using the same client, inner success is only savepoint success; email could be sent before an outer failure rolls back the invitation. This is a composability hazard, not a claim that today's RPC already nests it. [S15]

**Proposal alternatives:**

- Keep best-effort delivery and require a top-level coordinator to deliver only after the actual outer transaction returns. State the crash window and prohibit hidden delivery inside reusable transactional operations.
- Add true outer-transaction-aware after-commit hooks if needed; nested registrations must merge on success, disappear on rollback, and run only after successful outer COMMIT. Ordinary Effect scope finalizers are not commit callbacks. This still leaves a crash gap.
- Record a durable delivery intention in the same transaction and relay only committed rows. Define claim/retry behavior, failure visibility, duplicate suppression/provider idempotency, stale replacement links and expiry. Completion is recorded after provider success; crash between send and completion can duplicate email. [S12, S13]

**Evidence limit:** durable delivery is currently deferred and none of these proposals authorizes implementing it. Email is a better candidate for independently recoverable secondary work than splitting atomic acceptance and membership into eventual processing. Moving membership to events would require a different product contract for “accepted but not yet admitted.” [S1, S12]

## Open decisions and evidence limits

1. Are these cohesive modules within one context, or do invitation/membership have independent models requiring a context map? Current vocabulary does not settle that.
2. Does the membership owner validate invitation/bootstrap authority directly, or does a trusted application coordinator mint a restricted grant? Who owns grant freshness and audit attribution?
3. Which admission/role/duplicate rules justify an owning operation rather than a forwarding service? A single cohesive service can still expose distinct actions.
4. What is the desired linearization outcome for cancellation/replacement races, and what lock/isolation protocol is actually deployed?
5. Is delivery deliberately top-level best effort, outer-commit-aware best effort, or durable? Is provider-side idempotency available, and what should happen to replaced invitation deliveries?
6. Which constructed services capture actors, and how is their memoization confined to the intended request/invocation? Transaction context must remain available to all participating adapters.

This investigation read primary documents and installed source; it did not run race reproductions, query production settings, prove authorization safety, benchmark alternatives, or inspect an email provider's delivery guarantees. PostgreSQL references are pinned to 18; verify the deployed major/configuration. Spring references describe retrieved 2.1.1 behavior, not Recount dependencies. Effect claims are pinned to installed 4.0.2 and must be rechecked on upgrade. No evidence here requires CQRS, event sourcing, a general event bus, service extraction, or a deferred client executor.
