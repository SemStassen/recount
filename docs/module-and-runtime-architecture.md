# Module and Runtime Architecture

Recount has runtime-agnostic capability modules and an authoritative server runtime. The intended client/server seam is a deliberate architectural constraint: a future client runtime should execute shared command workflows by providing its own adapters. That runtime is deferred, not abandoned or implemented.

```text
kernel                  IDs, primitives, actors, generic ports/errors
modules → kernel        entities, policy, Commands, shared workflows/ports
protocol → kernel       independently versioned browser-safe RPC contracts
runtime-server          server adapters, queries, operations, composition
backend                 authentication and HTTP/RPC execution
interface               shared browser-safe UI, query/mutation state, host interfaces
web / desktop           host composition; desktop also owns its local recorder
```

Arrows above mean imports. Runtime-server imports modules/kernel and supplies database/provider adapters; backend composes runtime-server with protocol and infrastructure. Interface imports browser-safe module schemas, protocol, kernel, and UI. Web and desktop compose interface. Modules import neither database/server/transport code nor browser state, Electron, or provider SDKs. Protocol currently imports kernel rather than modules. Package manifests define the actual export surfaces; [the task map](index.md) connects these layers by capability.

## The shared command seam

A materialized Command expresses intent. A capability command Facade (currently named `*CommandHandlers`) loads through narrow repository ports, applies domain policy, and writes through those ports. Its workflow declares atomic scope through the kernel's `Transaction` interface. Effect Layers supply implementations; the workflow knows their contracts rather than their runtime technology.

Today, runtime-server provides SQL adapters and the backend invokes those workflows. Later, a client runtime may provide local adapters and execute the same decision logic for prediction. Keep those workflows and ports agnostic now so that future work can cross this seam without extracting domain behavior from database or transport code. The intended future executor is sufficient reason to retain this seam; a second shipping adapter is not required.

The seam is not a promise of interchangeable persistence guarantees. Each runtime must define lookup, ownership, transaction, and rollback behavior that satisfies the workflows it executes. Client prediction cannot establish server authority. Caller-facing reads remain runtime-owned and do not enlarge command repositories into a shared UI read model.

### Entry points

Capability `index.ts` files expose the interface for consumers. Where present, `composition.ts` exposes ports, row codecs, and handler Layers needed by runtime assembly. A service token may be reachable from both when another capability requires the same contract that a runtime implements; duplicate exports do not require duplicate services.

Within a capability, use relative imports. Across capabilities, use the other capability's public entry point. Runtime adapters and composition roots may use `/composition`. Package exports restrict package-specifier subpaths; they do not mechanically prevent every internal relative/alias import. This is an authoring rule, not a claim that the entire dependency graph is currently enforced by a dedicated linter.

Pure schemas needed by both forms and server execution live in capability modules. The shared `Workspace`, `User`, and `LinearCredentialsValue` schemas define field validation; interface forms select their fields and type editable defaults with the form schema's `Encoded` type. Forms decode submitted values before invoking their transport. OTP rules remain local to the authentication UI. Protocol schemas remain independently owned, versioned wire contracts.

Sharing a schema does not move execution to the client. Workspace commands and operations, identity creation and updates, and integration provider calls remain in runtime-server. Credential redaction, encryption, persistence, authorization, and transactions remain server-owned. Server-only schemas stay with that runtime until another caller needs them.

## Commands

A Command represents caller intent that crosses a transport boundary or must later run in another runtime. Keep a Command server-only when its workflow is server-specific and has no intended shared executor; place it with its server runtime. Current server-only execution does not make a workflow server-specific when it belongs at the deferred client/server seam. Protocol handlers materialize payloads with `Command.makeEffect`; command modules receive only materialized Commands. System-derived work constructs entities directly with `Entity.make`.

A capability command module holds load-decide-write behavior intended for shared execution, including the deferred client runtime. Its repository port contains only the reads and writes that workflow needs. UI reads belong to runtime query services. A Facade should own a decision or atomic workflow rather than merely forwarding to a repository. Server-only operations remain in runtime-server.

## Server execution

Backend middleware authenticates the Session and resolves a trusted `WorkspaceActor`. Workspace RPC handlers use `withWorkspaceExecution` to provide a fresh, centrally composed `WorkspaceExecutionLayer` per invocation. The Layer exposes command handlers, operations, and queries; Workspace-bound repositories remain private dependencies. The wrapper preserves any additional handler dependencies for the caller to supply. Repositories retain the verified Workspace predicate; commands never receive caller-controlled authority or Workspace scope.

Execution scope follows authority, not capability names. Session-authorized operations such as creating a Workspace use application-composed operations and the current `SessionActor`; they do not require membership in an existing Workspace. Their cross-capability dependencies are wired in application composition. Database pools and encryption remain application-scoped.

Command Facades own the atomic scope of their workflows through the environment-agnostic `Transaction` port. Runtime adapters implement its transaction and rollback guarantees. Operations remain server-only when they orchestrate server-specific concerns. Protocol handlers decode payloads and map errors. Database adapters map database failures. Entities and transitions remain pure.

## Future client runtime

The existing Command, repository, and Transaction interfaces preserve future client execution. There is no browser command executor, delivery queue, retry protocol, or reconciliation flow today. Query atoms and the experimental Electric proxy do not fill that role.

Before implementation, decide the authoritative read/synchronization source, ordered delivery and ambiguous-failure retries, reconciliation of accepted/rejected/stale Commands, and whether a queue exists with defined persistence/recovery. Establish stable IDs and defaults, client adapter semantics, and authoritative authorization/transaction outcomes as part of those decisions. [ADR-0003](adr/0003-defer-optimistic-runtime-preserve-command-seam.md) is the re-entry gate.

## Host capabilities

Keep runtime, evidence, and derived proposals distinct:

| Name | Responsibility |
| --- | --- |
| **Desktop product** (`apps/desktop`) | One build and distribution package containing the application and recorder runtimes |
| **Application runtime** (`apps/desktop/src/application`) | Interactive application: main process, preload, renderer, native integrations, and on-demand classification |
| **Recorder** (`apps/desktop/src/recorder`) | Independent background runtime owning Screen Capture and local history access |
| **Recorded Activity** (`packages/interface/src/platform/recorded-activity.ts`) | Browser-safe host capability for capture controls and captured history; distinct from the Workspace's Activity classification |
| **Work Suggestions** (`apps/desktop/src/application/main/work-suggestions`) | Evidence preparation, bounded interval construction, classification validation, and reviewable proposals |
| **Work Classifier** (`native/work-classifier.swift`, `apple-work-classifier.ts`) | Private model adapter selecting existing Project/Activity IDs or unknown; not interval construction or approval |

Time Tracking owns accepted Time Entries and timers, not capture or inference. The classifier remains replaceable at the workflow's injected `classify` operation; provider-specific prompts, budgets, and process protocols stay behind that boundary.

Shared interface code depends on narrow browser-safe host interfaces in `packages/interface/src/platform`. Web and desktop supply their implementations. Operations may return environment-free Effects with recovery-relevant tagged errors. The interactive application runtime lives under `apps/desktop/src/application/{main,preload,renderer,bridge}`; the first three directories name execution contexts, and `bridge` contains Electron-free IPC declarations and codecs. The application main process creates windows and owns native integrations and recorder discovery. The renderer runs the shared UI; preload exposes its application bridge through Electron IPC. The independent recorder process owns capture and history. Desktop-local recorded-activity operation schemas in `apps/desktop/src/shared/recorded-activity-contracts.ts` are shared by renderer IPC and recorder RPC; IPC and RPC declarations explicitly bind those shared schemas to their transports. Adapters own channel names, encoding, and validation; forwarding methods remain explicit, and native-only evidence reads and recorder shutdown stay outside the renderer contract. Electron IPC and OS integrations stay in the desktop product; desktop-local contracts do not belong in the backend protocol package. [Desktop guide](../apps/desktop/README.md), [ADR-0007](adr/0007-separate-capture-intent-from-history-availability.md).

The Recorded Activity host interface describes capture readiness and Recorded Activity, not Screenpipe wire responses. The native recorder adapter decodes the pinned collector response and selects only app/window metadata, frame counts, estimated active time, and the range for the UI. `captureEnabled` is the saved on/off choice, distinct from runtime capture state. Retry preserves that choice; it does not enable disabled capture. Collector-specific state and response fields stay in desktop.

## Local Work Suggestions

The application main process owns the experimental local interval-to-suggestions workflow: native-only chronological recorder reads, deterministic candidate preparation, classification validation, and on-demand Swift classifier lifetime. Requests accept any finite, positive-length interval without a range-length cap; the review UI defaults to a selected day. The classifier alone invokes Apple's on-device Foundation Models; it is independent of the renderer and recorder/capture lifecycle. Shared interface owns domain-shaped browser-safe host contracts and ephemeral review/approval UI, not inference algorithms, prompts, process protocols, or model/provider configuration. Web composition reports the capability unsupported.

Generation reads a local evidence snapshot and a selected Workspace catalog snapshot without executing Workspace Commands. Individual approval explicitly transfers only edited Time Entry fields through the existing authoritative server create mutation; raw observations, evidence identities, and model outputs are neither uploaded nor persisted. This is not a client command executor and adds no delivery queue or reconciliation path. [Desktop guide](../apps/desktop/README.md#local-work-suggestions-experimental-mac-mvp).

## Decisions

- [ADR-0002: Command workflows, ports, atomic scope, and reads](adr/0002-command-side-repositories-and-runtime-owned-reads.md)
- [ADR-0003: Defer the optimistic runtime](adr/0003-defer-optimistic-runtime-preserve-command-seam.md)
- [ADR-0004: Commands only at intent seams](adr/0004-command-applicability-and-schema-construction-vocabulary.md)
- [ADR-0005: Bind Workspace execution per request](adr/0005-request-scoped-workspace-execution.md)
- [ADR-0007: Capture ownership and history availability](adr/0007-separate-capture-intent-from-history-availability.md)

See [the decision index](adr/README.md) for change triggers and consolidated decision history.
