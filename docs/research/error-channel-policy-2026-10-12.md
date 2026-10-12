# Typed failures, defects, and recovery boundaries

Date: 2026-10-12. **Evidence and proposals, not implementation policy.**

Implementation follow-up: the recovery-based policy is now recorded in [the architecture guide](../module-and-runtime-architecture.md#error-channels). Recount observations below describe the pre-change code. Keep this evidence for future retry classification and decisions about additional recoverable outcomes.

## Question and scope

Should Recount stop carrying database and encryption failures through shared operation error unions when no caller can meaningfully recover? This investigation reads cached primary source checkouts without fetching or changing dependencies. Maple is pinned at `26c40d616357f8f5491c37c582f99c9e779b8289`, Rat Stack at `4ff1dd01983bce3209e14f49ed9a2205dbf03fad`, Hazel at `e1ecc97662577068d0d174a595673a1a23acc13c`. These are observed revisions, not claims about latest upstream. Recount's installed Effect version is **4.0.2**.

## Effect supports this distinction

Typed failures describe anticipated control flow that callers can recover from; defects describe failures outside that intended flow. Defects remain in `Cause` even though they disappear from the typed error parameter. `orDie` converts typed failures into defects. Ordinary `catch` does not recover defects or interruptions. A low-level library can therefore expose a typed failure while an application adapter decides that an exhausted failure is unrecoverable for its consumers. [Official v4 distinction](https://effect.website/docs/v4/error-management/two-error-types), [defects and orDie](https://effect.website/docs/v4/error-management/unexpected-errors), [typed recovery](https://effect.website/docs/v4/error-management/expected-errors).

**Inference:** the useful question is which layer owns a concrete recovery decision, rather than whether a failure originated in infrastructure. A generic database failure with no application recovery need need not appear on every domain operation. A constraint violation, contention failure, missing record, or unreadable credential can still carry meaningful recovery semantics.

## References show a mixed policy

### Hazel: close errors at the caller that has no recovery

Hazel's organization resolver calls repository membership lookup with `Effect.orDie`, then handles absent membership as a typed permission failure. It retains the distinction between infrastructure failure and a legitimate denial. This is close to the proposed simplification, but the conversion occurs at a specific caller, not a blanket repository policy. [Resolver](https://github.com/HazelChat/hazel/blob/e1ecc97662577068d0d174a595673a1a23acc13c/apps/backend/src/services/org-resolver.ts#L37-L57).

Elsewhere Hazel retains typed database/schema failures and translates them through `withRemapDbErrors` into `InternalServerError`. That helper itself uses `Extract` and `Exclude`. Hazel therefore is evidence for selective containment, not proof that all shared failures should be defects or that generic error translation avoids type machinery. [Shared translator](https://github.com/HazelChat/hazel/blob/e1ecc97662577068d0d174a595673a1a23acc13c/packages/domain/src/errors.ts#L128-L163).

### Maple: keep database failures recoverable where retry and classification matter

Maple explicitly converts driver defects from failed transaction commit/rollback back into typed `DatabaseError`, because leaving them as defects would bypass contention retry, service error mapping, and telemetry classification. It preserves interruption rather than treating an interrupted rollback as an ordinary retryable failure. [Driver boundary](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/platform/DatabaseLive.ts#L100-L132).

Its shared database executor retries only classified PostgreSQL contention, logs exhausted failures, and maps them to a service-specific persistence error. Domain errors produced inside the transaction pass through. This reference chooses to retain typed persistence failures after retries; it does not apply `orDie` to all database errors. [Retry and mapping policy](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/platform/db-execute.ts#L44-L91).

Separately, Maple's HTTP boundary records original defects and returns a sanitized public unexpected error. The same boundary distinguishes request schema failures from invalid server responses. [HTTP boundary](https://github.com/MapleTechLabs/maple/blob/26c40d616357f8f5491c37c582f99c9e779b8289/packages/backend/src/http/error-boundary.ts#L14-L65).

### Rat Stack: explicit database errors remain repository contracts

Rat Stack declares `DatabaseError` on its run-log repository port. It maps invalid persisted row structure and inconsistent stored outcome data to that error, rather than dying. Its choice favors explicit persistence failures, including corruption, and is counter-evidence to a universal defects policy. [Port and decode implementation](https://github.com/joelhooks/rat-stack/blob/4ff1dd01983bce3209e14f49ed9a2205dbf03fad/packages/database/src/store.ts#L22-L109).

## Recount-specific consequences

Recount already has a request-level defect boundary that returns `InternalServerError`. Its current implementation discards the original defect before that conversion; any adoption of more defects should preserve server-side reporting of the original cause at this boundary. Reporting only the resulting empty HTTP error loses the useful diagnosis. [Current boundary](../../apps/backend/src/rpc/middleware/error-boundary.ts).

Raw Effect RPC defects must not be mistaken for ordinary HTTP 500 failures. In installed 4.0.2, the default server emits a protocol-level `Defect` for an unhandled defect; the client's corresponding branch dies all pending entries. Disabling fatal defects changes transport scoping, not the defect into a typed public error. Keep the existing sanitizing request boundary. [Installed server implementation](../../node_modules/.bun/effect@4.0.2/node_modules/effect/src/rpc/RpcServer.ts#L307), [installed client implementation](../../node_modules/.bun/effect@4.0.2/node_modules/effect/src/rpc/RpcClient.ts#L603).

Stored-row decoding failures already become `RepositoryError.Unexpected`. They should never be mistaken for request validation failures. If a persistence adapter makes these defects, retain not-found and other deliberate domain outcomes in its typed channel. Transaction infrastructure failures currently have their own wrapper; review that separately from failures raised intentionally inside a transaction. [SQL helpers](../../packages/runtime-server/src/shared/sql-errors.ts), [transaction implementation](../../packages/db/src/client.ts).

Encryption is not one uniform case. Recount treats invalid startup key configuration as defects already. An encryption operation failing with a valid configured key may have no business recovery. Decryption currently feeds the domain-level `IntegrationCredentialsUnreadableError`, however: that outcome can become a reconnect/re-enter-credentials action even though today's wire mapping is 500. Dying before this classification would erase that opportunity. [Encryption service](../../packages/runtime-server/src/shared/encryption.ts), [integration repository](../../packages/runtime-server/src/modules/integrations/integration-repository.ts).

## Proposed decision rule

Keep a failure typed at the interface when a consumer can take a distinct, safe action: reject invalid input, deny access, request fresh credentials, retry a classified transient operation, return absence, or resolve a concurrency conflict. Preserve lower-level typed failures privately until their owner has completed classification and any bounded recovery. Convert exhausted failures with no such consumer action to defects at that owner's boundary, retain the original cause, and let the RPC boundary report and sanitize them.

Retries belong before the conversion. Retrying every database failure is not equivalent to retrying a classified contention failure: an ambiguous write/commit result can make replay unsafe. Replay safety and transaction scope need an explicit decision. Debouncing controls invocation frequency; it does not recover a failed database or cryptographic operation. Those are design inferences from the separation of control flow and Maple's selective retry implementation, not a proposal to implement the deferred client retry runtime.

This could remove `RepositoryError.Unexpected`, exhausted transaction errors, and unrecoverable encryption errors from many domain-facing unions and shrink RPC translation. It would not eliminate request-validation, authorization, or recovery-relevant domain translation. No implementation changes were made in this investigation; which operations deserve the conversion remains the decision.
