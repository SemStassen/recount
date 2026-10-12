# Ceremony reduction in Recount and its references

Date: 2026-10-12. **Evidence and proposals, not implementation policy.**

## Scope and limits

The question is which repeated declarations and wrappers Recount can remove without obscuring responsibilities. This is a source review, not an implementation or behavior audit. Cached reference checkouts were read without fetching or modifying them. Sources below pin Rat Stack at `4ff1dd01983bce3209e14f49ed9a2205dbf03fad` and Maple at `26c40d616357f8f5491c37c582f99c9e779b8289`; they do not represent a claim about latest upstream. Recount was inspected at `16c6d37c0bfd854023a632967c7f9e522c9157c8`.

Constraints: preserve shared future-runtime intent and materialized defaults, explicit service Shapes with colocated implementation, runtime-specific adapters, actor-scoped execution, independent versioned wire contracts, and export-only `composition.ts` files. A reference pattern is evidence of an available technique, not proof that Recount should adopt its framework.

## 1. Highest confidence: factor repeated infrastructure error translation

Recount's Client RPC handlers repeat conversion of transaction and repository failures into `InternalServerError`, and repeated schema failures into `BadRequest`. Domain-specific `ClientNotFoundError` translation remains a separate decision. The handlers also repeat Command materialization, but that cannot be removed uniformly: Create materializes an ID; shared Commands record future-runtime intent. [Current handlers](../../apps/backend/src/rpc/client.ts), [Commands](../../packages/modules/src/client/commands.ts).

Maple separates uniform schema and unexpected-failure treatment from endpoint behavior using named HTTP middleware and one implementation of each transformation. [Boundary contracts](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/domain/src/http/api-boundary.ts#L30-L40), [boundary implementation](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/http/error-boundary.ts#L1-L65).

**Proposal:** start with ordinary pipeable RPC translators for the recurring infrastructure error tags, keeping recovery-relevant domain errors explicit at each endpoint. Recount already uses this exact scale of abstraction for SQL failures: a helper handles shared query/decode failures, and the caller supplies its own empty-result meaning. [Existing SQL helpers](../../packages/runtime-server/src/shared/sql-errors.ts). No new service, handler registry, or capability framework is needed. Treat request validation and response validation distinctly; a broken server-produced response must not become a client BadRequest.

## 2. High confidence when repetition appears: ordinary functions before service tokens

Rat Stack's intake erasure service delegates to private ordinary Effect functions. Those functions receive the existing contact-store service value and do useful work; they do not acquire their own Context token or require a factory layer. The public erasure service still has an explicit shape. [Private helpers and public service](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/core/src/intake-erase.ts#L16-L70).

Maple's provider rendering is a plain typed object. Its common runner owns shared timeout, status classification, error body formatting, and HTTP execution. The source specifically identifies six previously repeated provider arms as the motivation. [Extraction rationale and contract](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/services/alerts/delivery/Transport.ts#L1-L19), [common runner](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/services/alerts/delivery/runTransport.ts#L39-L92), [provider object](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/services/alerts/delivery/transports/webhook.ts#L12-L41).

**Proposal:** extract genuinely repeated behavior as an ordinary function inside its existing owner. Pass the narrow values or existing service value it needs. Reserve Context services for responsibilities with meaningful substitution, lifetime, or independently useful interfaces. Do not introduce `makeCreateX` functions to manufacture another function merely to shorten a service file. Recount already follows this approach for pure `updateClient`, `archiveClient`, and `unarchiveClient`; that is a pattern to continue, not something requiring restructuring. [Current functions](../../packages/modules/src/client/client.ts).

## 3. Useful locally: reuse schema fields within one ownership boundary

Recount already derives `ClientRow` from `Client.fields`, replacing only the storage-specific date field, and derives patch validation from the entity's name field. [Row](../../packages/modules/src/client/client-row.ts), [entity and patch](../../packages/modules/src/client/client.ts). Extend that approach to actual duplicated fields in the same capability. Selecting fields can reduce repetition, but a one-field schema does not necessarily become easier to read through a projection.

Rat Stack takes contract reuse much further: one schema-backed capability contract describes input, output, failures, and annotations; adapters project it into RPC and CLI interfaces. Its read implementation becomes a small call into ContentStore. [Contract model](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/contract.ts#L75-L112), [read implementation](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/apps/site/src/capabilities/read.ts#L1-L8), [RPC projection](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/to-rpc.ts#L31-L92), [CLI adapter](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/capability/src/to-command.ts#L22-L64).

**Limit:** this is not free simplicity. The contract framework adds substantial generic types, several adapters, and unsafe assertions when heterogeneous handlers are assembled. Recount currently has an intentional versioned protocol boundary; deriving all protocol DTOs from mutable domain entities would couple their evolution. Borrow local field reuse, not automatic cross-layer contract unification. [Recount versioned Client contract](../../packages/protocol/src/rpc/v1/client.ts).

## 4. Concrete selective experiment: infer server-only service APIs inline

Maple's OnboardingService uses `Context.Service<OnboardingService>()(id, { make: Effect.gen(...) })`, returns its public method object, and ends with `static readonly layer = Layer.effect(this, this.make)`. This removes a separate API interface and `.of` call without an exported `makeX` factory or separate implementation file. OrgIngestKeysService uses the same inline constructor form. [Onboarding declaration](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/services/org/OnboardingService.ts#L53-L74), [returned API and Layer](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/services/org/OnboardingService.ts#L299-L318), [ingest service declaration](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/services/org/OrgIngestKeysService.ts#L90-L103).

**Proposal:** try this on one server-only query service, such as ClientQueries, if the user chooses to relax the explicit Shape convention. The class, tracing names, Layer, and root wiring remain recognizable. Annotate method parameters explicitly because `.of` previously provided contextual parameter types. Compare navigation and inferred error/environment types before adopting it more widely. It reduces actual duplicated method signatures; it is a stronger candidate than moving those signatures to an exported factory merely to infer them.

Maple's RecommendationIssueService has an explicit API interface and colocated implementation, like Recount. It factors a private `runDb` translator within that implementation. It also uses Context.Service's constructor `make` facility; this moves Layer construction boilerplate but does not remove the API contract. [Interface, constructor, and private helper](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/services/errors/RecommendationIssueService.ts#L29-L99).

Rat Stack's generic ConfigService infers values from Config fields, but requires its own service factory and a type assertion. This is specialized infrastructure reuse, not evidence that all application services should infer their public contracts. [ConfigService abstraction](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/core/src/config-service.ts#L1-L50).

**Limit:** keep explicit shared port and operation Shapes where they stabilize a runtime seam. Inferred server-only APIs can accidentally expose dependencies or incidental methods, and would change the current convention. Inference also remains useful for private intermediate data and helper results. Do not add an exported constructor solely to infer a Shape. [Current ClientQueries contract and implementation](../../packages/runtime-server/src/modules/client/client-queries.ts).

## Ranked conclusion

1. Consolidate repeated RPC infrastructure error translation with narrow ordinary helpers.
2. Experiment with inline inferred server-only service APIs, subject to an explicit change of convention; keep shared port contracts explicit.
3. Keep private decomposition ordinary; extract only repeated meaningful behavior, especially as providers multiply.
4. Reuse same-capability schema fields where it makes a concrete declaration simpler.
5. Review server-only copying Commands individually; retain materialized defaults and shared future-runtime intent. There is no evidence for deleting every ID-only shared Command.
6. Leave export-only composition, execution-root wiring, versioned protocol independence, and transaction ownership intact.

The strongest evidence supports removing repeated policy and mechanics. It does not support replacing recognizable services with a descriptor framework, adding more export facets, or grouping capabilities merely because they share a helper. No implementation changes were made in this investigation.
