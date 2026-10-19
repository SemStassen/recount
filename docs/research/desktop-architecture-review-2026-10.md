# Desktop architecture review — 2026-10-16

Implementation follow-up: the three recommendations have now been applied in the working tree. The findings below describe the pre-refactor snapshot; [the desktop guide](../../apps/desktop/README.md) describes current behavior. The full repository verification passed. An isolated real-Electron probe using the actual preload/IPC/window owner and inert `/bin/cat` children verified cleanup on document reload and forced renderer crash, followed by successful generation in the replacement renderer. Packaged macOS consent/power and actual Screenpipe/Foundation Models qualification remain open, so the pinned reference evidence and original verification limits are retained.

Original review: executable working-tree code, including existing uncommitted desktop/package changes, against base HEAD `c4c982283179f2a5e57ca1514d27d0ef61b1307a`. Local links refer to that reviewed working tree, not necessarily HEAD. No implementation changes or commits were made during the original review.

The application/recorder split is appropriate and already uses Effect substantially. Keep it. The strongest improvements concern **when capture starts, what may be recovered, and who owns work after its window disappears**. A package split, general event bus, new command runtime, or wholesale service conversion would not address the demonstrated problems.

## 1. Make recorder construction prompt; own startup as cancellable background work

**Evidence and problem.** [Recorder construction](../../apps/desktop/src/recorder/recorder.ts#L329) registers shutdown and then awaits initial reconciliation. [Composition](../../apps/desktop/src/recorder/composition.ts#L57) provides that Recorder Layer to the merged tray, power-event, and RPC Layers. Consequently, with Capture Enabled restored, none of those consumers acquires until initial capture acquisition finishes. The consent request can take [30 seconds](../../apps/desktop/src/recorder/screen-capture-access.ts), followed by the separate [30-second readiness deadline](../../apps/desktop/src/recorder/screenpipe/session.ts#L104). These are separate stages, not one 30-second startup budget.

Later enable/retry/wake operations have the same responsiveness problem: [reconciliation and session acquisition](../../apps/desktop/src/recorder/recorder.ts#L179) run while holding the recorder's sole semaphore. Suspend, lock, disable, and status reads queue behind slow startup. At initial launch, a power transition during acquisition has no registered listener; `initiallyLocked` was sampled before acquisition and there is no later resampling. Missing such a transition follows from the registration order; its frequency on real devices has not been measured.

A disposable probe supplied a session acquisition blocked on a Deferred. After enable entered acquisition, suspend remained incomplete until the Deferred was released. Output was `while-starting ["startup-entered"]`, then `after-readiness ["startup-entered", "suspend-completed"]`. This demonstrates serialization latency, not a deadlock or measured production incident. Existing [power/recovery tests](../../apps/desktop/src/recorder/recorder.test.ts) exercise completed acquisition, rather than suspend during acquisition.

**Proposed ownership and interface.** Keep Recorder as the sole owner of persisted capture intent, eligibility, and recovery budget. Construct it without starting Screenpipe. Expose a private, single-owner startup/run operation to the recorder execution root. Install power listeners and control surfaces before starting that operation; encode that dependency explicitly in composition rather than relying on `Layer.mergeAll` order. Reconcile the current lock state when attaching listeners.

Separate short state transitions from slow acquisition:

1. Under the existing semaphore, record `starting` and reserve an attempt identity and its scope/fiber.
2. Acquire consent and the child outside the semaphore, owned by the recorder scope.
3. Re-enter serialization to publish success only if the attempt remains current and capture remains eligible. Otherwise close that attempt's scope.
4. Disable/suspend/shutdown invalidate the attempt immediately and interrupt/join it outside the lock before declaring capture stopped. Do not join a worker while holding a permit that worker needs to finalize.

Reuse the collector's existing session-identity check and per-session query scopes. Limit uninterruptible regions to registering ownership and updating state; consent, readiness, network reads, and retry sleeps must remain interruptible. Define initial acquisition failure as visible `failed` state while tray/RPC remain available. Fatal construction failures such as unreadable preferences still follow an explicit startup policy; do not silently reset persisted intent.

**Reference and tradeoff.** Hazel's [Discord gateway construction and background Layer](https://github.com/MapleTechLabs/hazel/blob/4fb8080d3c5ae4704ffb37b200f9ff188a0ef865/apps/backend/src/services/chat-sync/discord-gateway-service.ts#L650-L756) separates constructing a usable service from running its long-lived connection, and [its execution root](https://github.com/MapleTechLabs/hazel/blob/4fb8080d3c5ae4704ffb37b200f9ff188a0ef865/apps/backend/src/index.ts#L35-L58) assembles background work. The transferable pattern is a separately scoped run effect, not Discord's protocol or its error handling. Recount needs stricter ordering because power events determine capture eligibility. This adds a pending-attempt state, but earns prompt control and removes startup-dependent listener gaps; it does not require a mailbox framework.

**Acceptance and proportionate verification.** With acquisition held on a Deferred, tray/RPC/listeners must already be installed; status must return `starting`. Suspend or disable must cancel acquisition without releasing the readiness gate, close any partial child, and prevent a stale completion from becoming `ready`. Shutdown must join all owned work and reject further starts. Extend existing recorder collaboration tests with one gated acquisition and finalizer counter, plus an initial-composition ordering case. Retain existing recovery and query-cancellation tests. Manually verify packaged consent + lock/suspend + quit once on macOS; mocked listeners cannot establish actual OS behavior.

## 2. Put the collector contract above Screenpipe and recover only classified failures

**Evidence and problem.** [RecorderOptions](../../apps/desktop/src/recorder/recorder.ts#L20) and [collector](../../apps/desktop/src/recorder/recorder.ts) depend on `ScreenpipeSession`; that type derives query members from the concrete [ScreenpipeClient service](../../apps/desktop/src/recorder/screenpipe/session.ts#L40). Collector also constructs `ScreenpipeError`. Policy therefore knows the vendor adapter's types, while its injected acquisition accepts an unconstrained generic error. [Composition](../../apps/desktop/src/recorder/composition.ts#L29) compensates by capturing selected platform services and providing a closed acquisition effect. This is functional dependency injection, but it leaves the recorder's required acquisition/failure contract implicit.

More significantly, [reconcileCapture](../../apps/desktop/src/recorder/recorder.ts#L184) catches every Cause, marks capture failed, and schedules recovery. A probe using `acquireSession: Effect.die(new Error("programming-bug-probe"))` produced a **Success** exit from `setCaptureEnabled(true)` with capture enabled and state failed. Logging preserves some evidence, but policy cannot distinguish a known operational failure from a broken invariant. With the normal retry budget, both take the same recovery path. Returning status after an expected startup failure is intentional and useful; treating a programming defect identically is the issue.

Related local evidence:

- [Readiness](../../apps/desktop/src/recorder/screenpipe/session.ts#L104) retries every typed health failure until timeout. Missing executable, denied permission, failed spawn, health timeout, and unexpected exit are ultimately collapsed rather than giving recovery an explicit classification.
- [Session exit](../../apps/desktop/src/recorder/screenpipe/session.ts#L124) discards the numeric exit code with `asVoid`. Collector correctly treats any unsolicited exit as unexpected, but diagnostics lose the code.
- [RPC recovery](../../apps/desktop/src/recorder/rpc/handlers.ts#L37) mixes broad Cause recovery for status/mutations with typed-only mappings for history. Choose a consistent defect-sanitization policy at the transport edge; do not infer a process-wide failure policy from a generic catch.
- [Preference saving](../../apps/desktop/src/recorder/preference-store.ts#L60) installs temporary-file cleanup only around rename, after writing. A partially failed write can escape that cleanup. Removal uses `orDie`, so a routine cleanup failure can escape the advertised `RecorderPreferenceStoreError` channel. The successful-save and rename-failure tests do not exercise these branches.

**Proposed ownership and interface.** Add one recorder-owned `collector-session.ts` contract: the two product-shaped history reads, an exit observation retaining local diagnostic outcome, and a `CollectorSessionSource` service whose `open` requires Scope. Declare a small internal startup-error union classified by recovery action: user intervention/configuration failures versus potentially transient acquisition/readiness failures. Keep original causes locally; do not expose executable paths, tokens, or vendor payloads through host contracts. Screenpipe implements this contract; Recorder and collector import it rather than Screenpipe types. Tests already substitute acquisition, so this formalizes an existing seam rather than inventing portability.

The recorder root supplies `ScreenpipeSessionSourceLayer` with validated executable/data-directory configuration, consent adapter, HTTP client, filesystem, and spawner. The adapter captures its own dependencies when constructed. Recorder's Layer exposes its service requirements; remove the hand-picked ambient context from recorder composition. The session-specific URL/token and client still belong inside each acquired session: building that dynamic client Layer there is appropriate. Keep `acquireCollector` a private resource owner rather than promoting every helper into a Context service.

Use ordinary `catchTag`/typed recovery for known failures. Retry only the classified transient cases, with the existing bounded budget. Permission denial should wait for intervention/manual retry rather than repeatedly requesting consent. Preserve interruption and do not schedule recovery for an intentionally cancelled attempt. Unexpected defects should retain their Cause and reach an explicitly observed supervisor; choose to stop capture and keep controls available, or terminate the recorder root, deliberately. An unobserved scoped fiber is not sufficient failure supervision. Sanitize request defects at IPC/RPC boundaries without reclassifying them as collector startup failures.

For preferences, register cleanup around the whole temporary-file attempt, including write. Preserve atomic rename and the existing disable-before-save/enable-after-save rules. Log an ordinary cleanup failure with its path/cause; retain the primary typed write/rename failure, and do not claim that capture intent was lost if rename succeeded. A leftover temporary file is not by itself an unrecoverable invariant. Keep corruption/read errors typed until startup policy decides what to show or how to terminate.

**Deliberate defects.** The [Recorded Activity renderer's missing-preload `Effect.die`](../../apps/desktop/src/application/renderer/recorded-activity.ts#L25) is reasonable: this adapter is installed only for desktop, so absence violates composition. The [Work Suggestions renderer](../../apps/desktop/src/application/renderer/work-suggestions.ts) currently makes the same condition a generic expected failure; align the policy. Native consent denial, missing helpers, child crashes, timeouts, malformed native replies, and temporary-file removal failures are operational outcomes with meaningful recovery behavior, not reasons to add `die`. Invalid classifier output already has typed `invalidResult`, and should keep it. Do not copy the server SQL defect policy indiscriminately into local desktop resources.

**Reference and tradeoff.** Effect 4.0.4's [service contract and Layer example](https://github.com/Effect-TS/effect/blob/e17ecdbe902aa7108f775c8ab9c0ddf9f38801ab/ai-docs/src/01_effect/03_services/20_layer-composition.ts#L22-L65) keeps service requirements visible for root composition. Its [Node spawner implementation](https://github.com/Effect-TS/effect/blob/e17ecdbe902aa7108f775c8ab9c0ddf9f38801ab/packages/platform/node-shared/src/NodeChildProcessSpawner.ts#L549-L626) provides the resource seam Recount already uses: scoped acquisition, typed platform failures, exit observation, and termination escalation. Reuse these facilities; the recorder-owned interface adds capture policy and product history semantics, not another process runner. The extra contract earns a reviewable recovery policy and breaks a concrete reverse dependency. It is not a reason to support another collector. Do not mechanically replace preference cleanup with a scoped temp-file helper: [this version's implementation](https://github.com/Effect-TS/effect/blob/e17ecdbe902aa7108f775c8ab9c0ddf9f38801ab/packages/platform/node-shared/src/NodeFileSystem.ts#L502-L514) itself uses `orDie` for removal. Register explicit cleanup with the chosen policy, in the destination filesystem so rename stays atomic.

**Acceptance and proportionate verification.** Recorder/collector must import no `screenpipe/*` module. A denied-permission case starts no child and spends no automatic retry budget; a transient startup failure follows the configured bound; an injected defect remains a defect at the selected supervisor and is not retried. Cancellation leaves no recovery fiber. Extend the existing acquisition substitutes and TestClock recovery test for these distinct outcomes. Add a small FileSystem fault substitute to the existing preference test for partial write and removal failure; no new fixture framework. Preserve the real-filesystem rename-failure test and all existing transport error assertions.

## 3. Tie read/generation requests to the live renderer, not just the application process

**Evidence and problem.** [ApplicationIpcLayer](../../apps/desktop/src/application/main/register-ipc.ts#L36) has one process-scoped `FiberSet.makeRuntimePromise`; sender trust is checked when a request enters. [MainWindow's close callback](../../apps/desktop/src/application/main/main-window.ts#L106) clears a reference but does not cancel that sender's requests. On macOS [window-all-closed](../../apps/desktop/src/application/main/lifecycle.ts#L19) intentionally leaves the application running. [WorkSuggestionHost](../../apps/desktop/src/application/main/work-suggestions/work-suggestion-host.ts#L40) forks generation into its application-owned scope and remains busy until the awaiting request completes or is interrupted.

The renderer bridge uses Promise-based `ipcRenderer.invoke`; interrupting a renderer-side Effect does not send a cancellation message. Normal UI cancel and React cleanup **do** explicitly call `host.cancel(runId)` through the bridge; the [host cancellation test](../../apps/desktop/tests/work-suggestions/workflow.test.ts) proves that route waits for cleanup. That is a useful existing mechanism. It does not cover renderer crash, forced reload, or window destruction, where cleanup code cannot be relied on. The missing ownership link is demonstrated by the code; actual orphaned inference after renderer death remains an unverified Electron-runtime hypothesis. The five-minute generation timeout and 45-second recorder transport timeout bound some waste; they do not define appropriate ownership.

**Proposed ownership and interface.** Keep IPC handler registration process-scoped, but dispatch read/generation invocations through a scope/FiberSet owned by the current webContents document lifetime. Close that scope on destruction, renderer loss, and replacement of the main document. Create a fresh owner for the next document; a sender ID alone does not distinguish reloads. A narrow Electron adapter reports these lifecycle events to the application owner; it need not leak Electron objects into `WorkSuggestions` or shared UI.

Interrupting the generate invocation already triggers [WorkSuggestionHost's onInterrupt cleanup](../../apps/desktop/src/application/main/work-suggestions/work-suggestion-host.ts#L101), which interrupts/joins its native run. Reuse that path before changing its concurrency model. Keep one active generation and the existing explicit cancel operation. Scope ordinary history reads to the renderer as well. For capture mutations, define a distinct rule: once accepted by the recorder, its short intent/state transition must finish consistently under recorder ownership, even if the caller disappears. Caller cancellation must not undo an accepted setting or trigger an automatic ambiguous retry. This does not require a persisted delivery queue.

**Reference and tradeoff.** Effect's [FiberSet implementation](https://github.com/Effect-TS/effect/blob/e17ecdbe902aa7108f775c8ab9c0ddf9f38801ab/packages/effect/src/FiberSet.ts) supplies scoped callback runners, already used successfully by Recount's IPC test. The change is selecting a narrower owner, not adding another Promise runtime. Hazel's [scoped desktop-menu listener](https://github.com/MapleTechLabs/hazel/blob/4fb8080d3c5ae4704ffb37b200f9ff188a0ef865/apps/web-foldkit/src/platform/desktop-menu.ts#L16-L49) acquires native subscriptions and releases them when their consumer scope ends; its Tauri lifecycle cannot be copied as Electron semantics. Document ownership adds lifecycle cases to test, but avoids adding generic request IDs/cancellation messages to every operation when native main already observes renderer death.

**Acceptance and proportionate verification.** Start a stalled generation, destroy/reload/crash its renderer while keeping application main alive, and observe classifier cleanup and release of the busy state. A replacement renderer can start a new generation; no old result is published. Closing the application window still leaves the independent recorder and Capture Enabled setting intact. Extend the current IPC integration test to exercise owner closure with the real WorkSuggestionHost and a finalizer-counting adapter. Add one manual packaged macOS renderer-loss check using a real helper process. Existing fake streams establish protocol cleanup, not OS process death.

## Evidence map and constraints behind the recommendations

### Workflows traced

| Workflow | Dependency direction and ownership | Existing guarantees and limits |
| --- | --- | --- |
| Process selection/start | `main.ts` → synchronous `prepareDesktop` → application start or dynamically loaded recorder start; NodeServices/config supplied at root | Separate profiles/singletons; one root fiber; recorder has early quit/signal listeners before bundle load. `app.exit` follows root completion/cleanup. Application signal handling is not symmetric with recorder's; abrupt process death is outside graceful scope guarantees. |
| Application ready/quit | `ApplicationLayer` → MainWindow, RecorderConnection, WorkSuggestionHost, IPC; lifecycle waits for ready, opens/focuses, waits for quit | Scoped Electron listeners and callback runners; window-open failures logged/dialog/quit; main-window finalizer destroys remaining window. These are worth retaining. |
| Capture control | renderer host → preload → IPC contract/handler → RecorderConnection → authenticated loopback RPC → Recorder → collector → Screenpipe | Renderer sees browser-safe schemas. Native RPC and collector credentials stay in desktop. Persisted preference belongs to OS user, independent of backend identity. Initial acquire/control serialization causes finding 1. |
| History | same chain → session-bound Screenpipe client → summary decoding/product mapping or bounded chronological evidence reads | Collector forks query under its session scope, Recorder awaits outside its semaphore, and scope closure cancels queries. Evidence adapter requires two matching complete bounded reads; this detects pagination drift, not transactional snapshot isolation. |
| Unexpected collector exit | child exit → collector monitor → serialized identity check → close old session → Recorder recovery | Old exits cannot affect replacement sessions; retry delay and eligibility are recorder-owned. Failures/defects are overcollapsed as in finding 2. No claim of continuous capture health: `/health` startup currently checks HTTP success, not proof of fresh OCR observations. |
| Work Suggestions | renderer/preload IPC → WorkSuggestionHost → native recorder evidence + injected classifier → deterministic preparation/validation → local result | One on-demand classifier per run; Stream/Queue protocol, message bounds, 60-second exchange and five-minute run limits; explicit cancel waits for cleanup. No server command execution, background inference, raw-evidence upload, or persistence. Finding 3 concerns lost callers. |
| Full quit / independent launch | tray → Recorder.shutdown → singleton quit request → recorder app.quit; root scope closes RPC/tray/collector | Intent is retained; pending recovery is cancelled. Detached application/recorder launches use child `unref`, intentionally releasing scoped termination ownership. Graceful finalizers do not prove survival under SIGKILL, update safety, or login launch behavior. |

The source owners are [entrypoint](../../apps/desktop/src/main.ts), [application lifecycle](../../apps/desktop/src/application/main/lifecycle.ts), [recorder loader](../../apps/desktop/src/load-recorder.ts), [collector](../../apps/desktop/src/recorder/recorder.ts), [connection](../../apps/desktop/src/shared/recorder-connection/client.ts), [RPC server](../../apps/desktop/src/recorder/rpc/server.ts), [workflow](../../apps/desktop/src/application/main/work-suggestions/work-suggestion-generation.ts), and [detached launch adapter](../../apps/desktop/src/shared/application-process.ts). `shared` imports neither runtime; app-ui's host contracts remain browser-safe. The concrete Screenpipe-type dependency inside recorder is the narrower exception to improve, not evidence that the package graph needs replacing.

### Installed APIs, references, and platform choices

Inspected `opencode.jsonc` and selected **Effect-TS/effect** for installed-version semantics and **HazelChat/hazel**, which redirects to **MapleTechLabs/hazel**, for service/background composition. Two repositories are enough. Hazel desktop uses Tauri, so it supplies no evidence about Electron singleton, power, or renderer events. Its backend service pattern fits recorder startup because both need a promptly constructed control interface and separately owned long-lived work. Do not borrow unrelated backend/Tauri infrastructure.

Recount's manifest/catalog and installed packages report `effect`, `@effect/platform-node`, and `@effect/vitest` **4.0.4**. The pinned Effect source commit is `e17ecdbe902aa7108f775c8ab9c0ddf9f38801ab`; the inspected Hazel commit is `4fb8080d3c5ae4704ffb37b200f9ff188a0ef865`. Check source signatures rather than importing Effect 3 recipes: this tree uses `Context.Service`, scoped `Layer.effect`, `Effect.forkScoped`/`forkIn`, `effect/http`, and `effect/process`. No Effect upgrade is proposed.

Most runtime OS work already uses suitable platform APIs: FileSystem, Path, Config, HttpClient, ChildProcess, NodeSocketServer, and NodeHttpServer. Preserve that. `node:http.createServer` is the factory required by `NodeHttpServer.make`, not a parallel handwritten HTTP implementation. `findAvailablePort` uses a scoped socket server; releasing that probe before Screenpipe binds leaves a real port-reservation race, but no reproduced collision justifies new reservation infrastructure here. Keep it a typed startup failure.

The new [bundled renderer adapter](../../apps/desktop/src/application/main/bundled-renderer.ts) still uses Node path/URL helpers and a manual unmount callback. When adding document ownership, supply `Path.Path` there and acquire/release protocol registration as an Effect resource. Keep `electron.net.fetch`, origin/header policy, and `protocol.handle` inside the Electron adapter: an Effect HTTP client is not a drop-in replacement for Chromium's cookies/session/protocol behavior. No functional gain warrants converting pure URL calculations into services.

Verified locally in the installed Node spawner: the finalizer skips termination after `unref`; `forceKillAfter` escalates to SIGKILL for an owned child. Preserve the deliberate difference between detached product-runtime launches and owned Screenpipe/classifier children. This source verification supports intended ownership, not complete real-Electron/process-tree coverage.

### Verification performed and remaining uncertainty

`vp run @recount/desktop#test`: **20 test files passed, 70 tests passed, one smoke test skipped**. The first sandboxed run could not bind loopback (`EPERM`); the same suite passed with loopback access. That environment failure is not a desktop defect. No implementation code was changed, so no code-change check/build claim is made.

Read the existing tests for bootstrap listener ordering, main-window policy, IPC registration/partial cleanup/process-scope cancellation, real loopback RPC authentication and rediscovery, recorder persistence and power/recovery, history integrity, real Bun fake-Screenpipe termination, and classifier framing/cancellation. Two disposable Effect probes exercised the real Recorder implementation with substituted acquisition: semaphore blocking during startup and defect-to-status conversion. They introduced no repository test infrastructure.

The Screenpipe smoke test, real packaged Electron process independence, consent behavior under power changes, renderer-crash cancellation, and actual Foundation Models inference were not run. Existing classifier tests supply process streams; they do not prove native OS termination. Treat platform-specific consequences accordingly. No performance or battery finding is claimed.

The hard upstream licensing boundary remains `892199f742e46d0c5d9e8c06687b35ca7c2b6547`, with snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e` and the existing local consent patch. Only Recount's pinned adapter/build configuration was inspected for this review; no newer Screenpipe source was used. The already documented frame-authentication exemptions remain a distribution concern, not evidence for upgrading or broadening this refactor.

## Proposed module layout

Retain the current application/recorder/shared organization. Only the new ownership seams earn new files:

```text
apps/desktop/src/
  main.ts                              # sole native process execution entry
  application/
    start.ts                           # early application events/menu
    bridge/                            # existing browser-safe IPC codecs
    preload/                           # existing narrow Promise bridge
    renderer/                          # existing AppHost adapters
    main/
      composition.ts                   # application services + native assembly
      lifecycle.ts                     # application ready/quit lifetime
      main-window.ts                   # window + current document ownership
      renderer-request-owner.ts        # document scope/runners; no generic job system
      register-ipc.ts                  # registration, trust, dispatch policy
      bundled-renderer.ts              # scoped Electron protocol adapter
      recorded-activity/handlers.ts
      work-suggestions/                # keep host/workflow/preparation/classifier
  recorder/
    composition.ts                     # storage, session source, controls, then run
    recorder.ts                        # intent, eligibility, bounded recovery
    collector.ts                       # private attempt/session/query scopes
    collector-session.ts               # recorder-owned contract + startup failures
    preference-store.ts                # atomic persistence and cleanup policy
    power-events.ts                    # scoped Electron power adapter
    screen-capture-access.ts           # Electron consent adapter
    tray.ts                            # scoped control surface
    rpc/                               # existing private transport handlers/server
    screenpipe/
      session.ts                       # ScreenpipeSessionSourceLayer + acquisition
      client.ts                        # authenticated vendor HTTP/decode
      activity-summary.ts
      recorded-activity-evidence.ts
      generated/                       # generator-owned pinned contracts
  shared/                              # paths/bootstrap/detached launches/contracts/RPC client
```

`renderer-request-owner.ts` can remain private to `main-window.ts` until dispatch actually needs a separately testable interface. Likewise, keep the new session contract in one file rather than adding empty `ports`/`adapters` directories. Move wiring out of WorkSuggestionHost's static Layer only if needed to provide the new request owner; its injected `make` and workflow classifier seam already offer useful depth. Do not move inference algorithms into app-ui, collector types into shared domain, or desktop RPC into server protocol.

## Ordered refactoring sequence

1. **Make acquisition failures explicit (finding 2).** Introduce the recorder-owned session-source contract, map existing Screenpipe outcomes at that adapter, and wire its Layer at recorder composition. Preserve behavior apart from distinguishing defects and intentional interruption. Extend the existing recovery tests before introducing asynchronous startup, so new supervision cannot silently swallow a defect. Include the small preference cleanup correction as a separate local change.
2. **Decouple construction and control from acquisition (finding 1).** Register controls/listeners before the scoped run. Introduce cancellable attempt identity and publish-under-lock logic; keep reads outside the lock. Verify gated startup/power/disable/shutdown and stale completion, then retain the existing real-child cleanup suite.
3. **Close application work with its document (finding 3).** Add renderer ownership at the Electron edge, dispatch reads/generation through that owner, and reuse host interruption cleanup. Explicitly preserve recorder-owned accepted mutation semantics. Verify replacement-window generation and capture independence.
4. **Validate the combined lifetime changes.** Run `vp check` and the existing desktop suite; use `vp run ready` for full repository verification. Perform the focused packaged macOS consent/power/renderer-loss/independent-quit checks described above. Change guidance only if the accepted lifetime contract changes; retain ADR-0007 and ADR-0003's future client/server seam. No migration, compatibility alias, new client executor, automatic retry queue, Screenpipe upgrade, or commit is part of this proposal.
