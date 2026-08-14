# Rocicorp Zero as a Reference for Recount's Project Write Path

## Scope and verdict

This report uses Zero's current mutator architecture at [`rocicorp/mono@32a0b6f`](https://github.com/rocicorp/mono/tree/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e) and the [official Mutators documentation](https://zero.rocicorp.dev/docs/mutators). It compares those mechanics with Recount's current Project module and runtimes, not with Zero's deprecated CRUD-mutator API.

Zero validates Recount's main direction: construct stable intent once, share deterministic write behavior, run prediction against local facts, and re-run authoritatively inside a server-owned transaction. Recount should keep its Effect-native, capability-specific Facade and narrow repository port. Zero's generic registry, wire-name dispatch, broad transaction object, rebase metadata, and mutation receipt protocol solve framework and sync-engine requirements that Recount does not currently have.

## How Zero works

### Declaration, validation, and discovery

`defineMutator` pairs an optional Standard Schema validator with one async recipe receiving `{args, ctx, tx}`. `defineMutators` turns a nested definition tree into a registry, derives stable dot-separated names such as `issue.update`, and wraps execution so raw stored or wire arguments are validated before the recipe runs. A base registry can be deep-merged with server overrides while inherited entries retain their original mutator objects. See the [`defineMutator` implementation](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zql/src/mutate/mutator.ts#L57-L133), [`defineMutators`](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zql/src/mutate/mutator-registry.ts#L69-L143), and its [validation wrapper](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zql/src/mutate/mutator-registry.ts#L274-L324).

The official convention is one top-level `mutators.ts`, with nested namespaces and optional per-domain files assembled once at the top. The registry is both the client-call API and the server's name-to-implementation dispatch table. This is why discoverability and protocol identity are coupled in Zero's [Mutator Registries and `mutators.ts` convention](https://zero.rocicorp.dev/docs/mutators#mutator-registries).

Zero separates its replicated table/query schema from mutator argument schemas. zbugs declares table and relationship metadata in [`shared/schema.ts`](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/apps/zbugs/shared/schema.ts#L13-L50), while each command shape is validated beside its recipe in [`shared/mutators.ts`](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/apps/zbugs/shared/mutators.ts#L18-L78). Server dispatch calls `mutator.fn`, so the same validator protects authoritative execution from untrusted wire JSON.

### Shared logic and server authority

The same mutator recipe can run in both locations, but equality of outcomes is not promised. Zero explicitly says client and server implementations may differ, and client reads see only cached rows while server reads see authoritative data. Trusted identity belongs in server-derived `ctx`, not caller-controlled `args`. See [Architecture, Reading Data, and Context](https://zero.rocicorp.dev/docs/mutators#architecture).

zbugs demonstrates the intended extension mechanism. Its shared registry contains authorization checks, reads, and writes. `createServerMutators` builds a server registry from that base, overrides selected names, calls the shared `.fn`, replaces client-supplied timestamps with `Date.now()`, and adds notification work. Unoverridden names remain shared. See [`shared/mutators.ts`](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/apps/zbugs/shared/mutators.ts#L70-L140) and [`server-mutators.ts`](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/apps/zbugs/server/server-mutators.ts#L25-L80).

This is an explicit server wrapper around shared behavior, not a requirement that every shared recipe branch on its environment. Zero permits `tx.location` branches for small cases, but its own server-registry mechanism is the cleaner reference for substantial authorization, enrichment, or side effects. See [Server-Specific Code](https://zero.rocicorp.dev/docs/mutators#server-specific-code).

### Optimistic and authoritative execution

Zero gives the recipe a union transaction. The client form has `location: "client"` and `reason: "optimistic" | "rebase"`; the server form has `location: "server"`, `reason: "authoritative"`, and access to the underlying database transaction. Both expose schema-wide CRUD mutation and ZQL reads. See the [transaction contracts](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zql/src/mutate/custom.ts#L21-L81), [client adapter](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zero-client/src/client/custom.ts#L117-L180), and [server adapter](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zero-server/src/custom.ts#L108-L158).

On the client, the registry is converted into Replicache mutators and the same validated `mutator.fn` is invoked against the local transaction. On the server, the mutate endpoint looks up the same wire name and invokes `mutator.fn` against an authoritative transaction with trusted context. See [`make-replicache-mutators.ts`](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zero-client/src/client/make-replicache-mutators.ts#L65-L87) and the [zbugs endpoint](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/apps/zbugs/api/index.ts#L160-L187).

The client applies a mutation immediately. The server later commits its evaluation, replication supplies authoritative rows, and the client removes the acknowledged optimistic effect and rebases remaining pending mutations. A server acknowledgment can precede replication of the changed rows. See the official [Life of a Mutation](https://zero.rocicorp.dev/docs/mutators#life-of-a-mutation) and [Waiting for Results](https://zero.rocicorp.dev/docs/mutators#waiting-for-results).

### Transactions and side effects

Reads and writes in a Zero mutator are atomic, and throwing rolls the mutation back. The server processes each mutation through pre-transaction, transaction, and post-commit phases. Its transaction also records mutation ordering/results and retries a failed application mutation without re-running the recipe so the failure can be durably acknowledged. Those last-mutation-ID and receipt mechanics are sync protocol concerns, not general domain transaction patterns. See [transactional mutator reads](https://zero.rocicorp.dev/docs/mutators#reading-data), the [three processing phases](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zero-server/src/process-mutations.ts#L325-L406), and [`Transactor`](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zero-server/src/process-mutations.ts#L510-L666).

zbugs queues external notification callbacks and runs them with `Promise.allSettled` after `handleMutateRequest` completes. That is useful evidence for keeping external work outside the database transaction, but it is not durable. Zero's docs recommend a transactional outbox for reliable notifications and async work. See the [zbugs endpoint](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/apps/zbugs/api/index.ts#L168-L187) and [Notifications and Async Work](https://zero.rocicorp.dev/docs/mutators#notifications-and-async-work).

### What Zero's tests actually prove

Zero's framework tests assert registry names, invocation, validation, and base/override inheritance. Server tests assert that authoritative dispatch invokes the same validator wrapper, transformed inputs reach the recipe, invalid inputs do not, and transaction failures are recorded correctly. See [`mutator-registry.test.ts`](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zql/src/mutate/mutator-registry.test.ts#L69-L240), its [override tests](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zql/src/mutate/mutator-registry.test.ts#L393-L447), and the [server validation tests](https://github.com/rocicorp/mono/blob/32a0b6fc285f608719c4a81d122da2e8c6bf8c7e/packages/zero-server/src/process-mutations.test.ts#L1244-L1430).

At this revision, zbugs has no application test that runs a shared mutator against client and server adapters and compares business outcomes. Matching behavior is mostly obtained by invoking the same function and tested at the registry/validation plumbing level. That is not proof of equal outcomes, nor should it be: replicas can contain different facts and server overrides intentionally differ.

## Comparison with Recount

| Concern | Recount today | Lesson from Zero |
| --- | --- | --- |
| Declaration | [`project-commands.ts`](../../packages/modules/project/src/project-commands.ts) exposes named operation contracts with a strict plain-struct Command and a distinct Input only where construction changes its shape. The explicit `ProjectCommands` interface exposes executable methods backed by one direct `make` implementation. | Keep operation contracts explicit. Add generic preparation or registry layers only for concrete consumers. Zero's definitions build a reusable framework API and wire registry. |
| Shared behavior | Both runtimes construct the same Facade over a [`ProjectRepository`](../../packages/modules/project/src/project-repository.service.ts), and lifecycle decisions remain private inside the Facade implementation. | This is the useful core of Zero's shared recipe pattern with a narrower, domain-named interface and stronger locality. |
| Client prediction | The client decodes the named operation's Input or Command, constructs one stable Command where needed, executes the Facade against a pending overlay, then settles from the authoritative result. Prediction is protected by a state semaphore; only transport delivery is serialized by the delivery semaphore. See [`submit`](../../packages/runtime-client/src/project/project-client-runtime.ts). | Later predictions need not wait for earlier network responses, while ordered delivery avoids ambiguous settlement. |
| Server authority | The server's [`ProjectsOperations`](../../packages/runtime-server/src/operations/projects.ts) decodes each raw command, authorizes it, then runs the same Facade inside `Database.withTransaction`. The adapter locks the loaded row and maps persistence failures in [`project-repository.ts`](../../packages/runtime-server/src/project/project-repository.ts). | Keep decoding, authority, and transaction ownership in a transport-neutral application operation. |
| Validation | Effect Schema covers Input, stable Command, entity, patch, tagged errors, and database row decoding. Client methods decode unknown Input before prediction or transport; server methods decode unknown Command payloads before authorization or transaction work. Malformed data remains `SchemaError`, separate from semantic operation errors. | Decode untrusted data at each runtime seam before business code runs. Do not add operation-specific structural validation errors or a second validator system. |
| Discovery | One package barrel exposes named operation contracts, the executable `ProjectCommands` Facade, direct capability errors, and direct repository-seam exports. | Preserve explicit discovery without copying Zero's global dispatch machinery or flattening caller and adapter knowledge. |
| Matching tests | Separate reusable suites exercise repository laws and command conformance against the reference and client optimistic adapters. Server runtime tests separately prove decoding, authorization, and transaction orchestration. | This directly exercises same-command/same-facts behavior. The real Postgres adapter still needs integration coverage. |

## Recommendations

### Adopt now

1. Preserve one stable Command across prediction and authoritative execution. Client-generated IDs and timestamps that express caller intent must not be resampled on the server. Execution facts are different and should remain runtime-owned. Zero's zbugs override demonstrates the same semantic distinction, although Recount can encode it more directly in the Command shape.
2. Keep immediate optimistic prediction with serialized authoritative delivery. The current client runtime and its `predicts immediately while serializing delivery` test capture the right online-first rule without importing Zero's sync engine.
3. When Project gains server-only consequences, wrap the shared Facade in the server runtime: authorize, run the shared command, write outbox records in the same transaction, and execute external work from an outbox worker. Do not add `location` branches to `ProjectCommands`.
4. Keep authoritative decoding at the transport seam. Each explicit server method decodes unknown payloads with its operation's strict Command schema before authorization, preserving operation-specific types without introducing a generic dispatcher.
5. Make the parity statement executable with a small reusable command-conformance suite: identical repository facts, Clock, `workspaceId`, and Command must produce the same Project or tagged domain error for the reference, optimistic, and server adapters. Also run the repository contract against the real Postgres adapter once a database fixture exists. Keep runtime tests focused on orchestration rather than duplicating domain scenarios.

### Defer until required

- Durable client queues, restart recovery, automatic mutator rebase, per-client mutation sequence numbers, persisted mutation receipts, and structured `.client`/`.server` acknowledgments. These are justified by Zero's sync contract, not by Recount's current request/response write path.
- A generated name-to-command dispatcher. Add one only if a transport or durable queue needs union-oriented dispatch; keep it outside the shared capability API.
- Operation-specific idempotency beyond stable entity IDs. Add it with the first non-idempotent side effect or ambiguous retry requirement.

### Reject for this Effect architecture

- **A generic `defineMutator`/`defineMutators` layer in the domain core.** Zero must derive protocol names, validate stored JSON during rebase, infer framework-wide schema/context types, and expose a generic `Promise<void>` API. Recount already has Effect schemas, typed error channels, caller-oriented return values, and explicit Facade methods. A registry would duplicate those facilities and weaken per-operation contracts.
- **Zero's broad shared `Transaction` interface.** It exposes schema-wide CRUD, arbitrary queries, location/reason, client and mutation IDs, and a server-only raw database transaction. Recount's narrow `ProjectRepository` states the exact laws shared by local and authoritative adapters; runtime-owned transactions remain outside the domain module.
- **Environment branching inside shared Project logic.** `tx.location` is a pragmatic framework escape hatch, but server wrappers and Effect Layers make authority, authorization, and side effects more explicit and testable in Recount.
- **Zero-specific mutation ordering and receipt machinery.** Last-mutation-ID advancement, already-processed handling, failure persistence, and rebase are part of Zero's synchronization protocol. They should not become a generic Unit of Work or command bus.
- **In-process post-commit callbacks for consequential effects.** They can be lost after commit if the process exits. Recount's documented transactional-outbox direction is the appropriate durable pattern.

## Bottom line

The architectural reference to take from Zero is not its framework surface. It is the asymmetry underneath it: share the recipe and command intent, let the client predict from incomplete facts, let the server re-evaluate from authoritative facts inside its own transaction, and reconcile to the server result. Recount's current Facade, narrow repository port, explicit runtime methods, and Effect error/schema model already express that more directly for this codebase.
