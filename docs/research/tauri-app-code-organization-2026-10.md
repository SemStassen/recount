# Code organization in Tauri applications

Researched **2026-10-01**. Question: what can Recount learn from actual Tauri applications about readable desktop lifecycle code, window ownership, IPC, file names, and module boundaries?

These are observations and proposals, **not adopted implementation policy**. Recount currently uses Electron and intentionally runs the tracker and dashboard independently. A Tauri window manager cannot replace that process boundary directly. This research inspected source and repository trees; it did not build the applications or measure their maintainability. No upstream code was copied or dependencies changed.

## Sources and snapshot limits

The following commits were resolved from each repository's default-branch tree during research. Links below pin evidence to those snapshots, rather than assuming an old article still describes the current layout.

| Application | Snapshot | Why examine it |
| --- | --- | --- |
| Cap | [`97c0a450`](https://github.com/CapSoftware/Cap/tree/97c0a450a08bdadabece6fc526fba43ba8ae924d) | Recording, tray, recovery, and window behavior resemble Recount's native concerns. |
| Yaak | [`7f302536`](https://github.com/mountain-loop/yaak/tree/7f302536168585be4603aea09491a78b75c57070) | Explicit host boundaries and capability packages. |
| Readest | [`0e609a09`](https://github.com/readest/readest/tree/0e609a0991ddce97794fb9a2fe76ca456fb544ea) | Native and browser implementations of a common application service. |
| EcoPaste | [`5139d30b`](https://github.com/EcoPasteHub/EcoPaste/tree/5139d30b0f4c1309356a9b308c05092f1038bc9b) | A smaller window/tray utility for contrast. |

The official Tauri layout puts frontend code next to `src-tauri/`; `main.rs` calls the library entry point in `lib.rs` because desktop and mobile use different entry mechanisms. That framework requirement does not imply that every helper deserves a file. Tauri's single-instance plugin supplies the original application with a callback for another launch; focusing a window is application policy implemented in that callback. [Project structure](https://v2.tauri.app/start/project-structure/), [single-instance plugin](https://v2.tauri.app/plugin/single-instance/)

## Cap: descriptive native modules, with a caution about large entry points

The selected layout is:

```text
apps/desktop/
  src-tauri/src/
    main.rs, lib.rs
    windows.rs, tray.rs
    startup.rs, exit_shutdown.rs
    recording.rs, recovery.rs, permissions.rs, power_observer.rs
  src/
    routes/editor/
    routes/(window-chrome)/settings/
    components/
    utils/tauri.ts
crates/                         # capture/media capabilities
```

Cap names native files after the concern they own. `startup.rs` is a small readiness/timing module with internal Rust tests; `exit_shutdown.rs` owns exit-blocking reasons and shutdown-related state. These names tell a reader more than `helpers`, `manager`, or `common`. [Startup source](https://github.com/CapSoftware/Cap/blob/97c0a450a08bdadabece6fc526fba43ba8ae924d/apps/desktop/src-tauri/src/startup.rs), [shutdown source](https://github.com/CapSoftware/Cap/blob/97c0a450a08bdadabece6fc526fba43ba8ae924d/apps/desktop/src-tauri/src/exit_shutdown.rs)

Window identity and opening behavior are grouped in `windows.rs`, including `CapWindowId` and `ShowCapWindow`. Tray behavior lives separately in `tray.rs`. This is useful separation by substantial responsibility, not one file per function. Cap supports many window roles and associated capture policy, so its window abstraction is considerably broader than Recount needs. [Window module](https://github.com/CapSoftware/Cap/blob/97c0a450a08bdadabece6fc526fba43ba8ae924d/apps/desktop/src-tauri/src/windows.rs), [tray module](https://github.com/CapSoftware/Cap/blob/97c0a450a08bdadabece6fc526fba43ba8ae924d/apps/desktop/src-tauri/src/tray.rs)

The important counterexample: `lib.rs` has approximately **11,000 lines** at this snapshot. It mixes command implementations, state, composition, event handling, and tests. Its single-instance handler interprets deep links/project arguments and otherwise delegates to the main-window opening operation. Descriptive sibling files have not, by themselves, kept the entry module small. Cap is a useful behavior reference, not proof that copying its whole layout would improve readability. [Application library](https://github.com/CapSoftware/Cap/blob/97c0a450a08bdadabece6fc526fba43ba8ae924d/apps/desktop/src-tauri/src/lib.rs)

Cap collects commands/events through `tauri-specta` and exports the generated TypeScript bridge into `src/utils/tauri.ts`. Commands and associated types therefore share a generating source, avoiding independently maintained string/type lists. Frontend editor-specific helpers and tests live with editor routes; for example `project-config-save.test.ts` sits in `routes/editor/`. [Generated bridge](https://github.com/CapSoftware/Cap/blob/97c0a450a08bdadabece6fc526fba43ba8ae924d/apps/desktop/src/utils/tauri.ts), [editor tree](https://github.com/CapSoftware/Cap/tree/97c0a450a08bdadabece6fc526fba43ba8ae924d/apps/desktop/src/routes/editor)

**Reading path:** `startup.rs` → `exit_shutdown.rs` → the `ShowCapWindow` interface → single-instance handling in `lib.rs`. Start with the small modules rather than reading the entire library.

## Yaak: capability packages and an explicit host adapter

Yaak's current layout does not put its application shell in a conventional frontend `src-tauri/` directory:

```text
apps/yaak-client/               # React UI
  routes/, components/, hooks/, commands/, lib/
crates-tauri/
  yaak-app-client/src/          # main.rs, lib.rs, native app integration
  yaak-window/src/              # window.rs, window_state.rs
  yaak-fonts/                   # Rust implementation + TS entry + bindings
packages/platform/src/         # types, registry, tauri/, web/
```

The native `main.rs` performs early platform setup and calls the application library. The library composes plugins and lifecycle hooks. Its production single-instance callback focuses an existing window instead of creating another. This is concrete evidence that a second-launch handler and window-count policy are separate concerns. Yaak itself supports multiple windows, so its numbered main-window labels should not be copied into Recount. [Native entry point](https://github.com/mountain-loop/yaak/blob/7f302536168585be4603aea09491a78b75c57070/crates-tauri/yaak-app-client/src/main.rs), [application library](https://github.com/mountain-loop/yaak/blob/7f302536168585be4603aea09491a78b75c57070/crates-tauri/yaak-app-client/src/lib.rs)

`yaak-window` keeps creation and saved geometry together. Its `create_window` checks the requested label and focuses an existing window before building another. Related defaults and label conventions are in the same module, while persistence mechanics have a separate `window_state.rs`. This is an example of cohesive policy with a justified implementation split. [Window source](https://github.com/mountain-loop/yaak/blob/7f302536168585be4603aea09491a78b75c57070/crates-tauri/yaak-window/src/window.rs)

The most transferable boundary is `packages/platform`: browser-safe interfaces describe RPC, subscriptions, and window operations; the desktop entry installs the Tauri implementation, and the web entry swaps the implementation. The interface explicitly limits Tauri imports to the host adapter. Recount already intends this boundary for shared interface code, so the lesson is to preserve and enforce its existing narrow host interfaces. [Platform contract](https://github.com/mountain-loop/yaak/blob/7f302536168585be4603aea09491a78b75c57070/packages/platform/src/types.ts), [desktop composition](https://github.com/mountain-loop/yaak/blob/7f302536168585be4603aea09491a78b75c57070/packages/platform/src/index.ts)

`yaak-fonts` illustrates capability colocation: a Rust plugin contains `commands.rs`, its command payload uses `ts-rs` to export a TypeScript binding, and the same package's `index.ts` exposes `listFonts()` and `useFonts()`. This keeps transport knowledge near the capability without requiring a file per operation. The UI otherwise has broad components/hooks directories with some feature subdirectories; tests such as editor `jsonPath.test.ts` are colocated. [Font command/type](https://github.com/mountain-loop/yaak/blob/7f302536168585be4603aea09491a78b75c57070/crates-tauri/yaak-fonts/src/commands.rs), [frontend font API](https://github.com/mountain-loop/yaak/blob/7f302536168585be4603aea09491a78b75c57070/crates-tauri/yaak-fonts/index.ts), [frontend tree](https://github.com/mountain-loop/yaak/tree/7f302536168585be4603aea09491a78b75c57070/apps/yaak-client)

**Reading path:** platform `types.ts` → platform `index.ts` → `yaak-fonts/index.ts` and `commands.rs` → `yaak-window/window.rs`.

## Readest: platform substitution and a broader service tradeoff

Readest combines conventional frontend layers with some capability directories:

```text
apps/readest-app/
  src-tauri/src/
    main.rs, lib.rs
    window_state.rs, linux_single_instance.rs
    macos/window.rs, macos/menu.rs
    localsend/{commands.rs, events.rs, identity.rs, service.rs}
  src/
    services/{appService.ts, nativeAppService.ts, webAppService.ts, environment.ts}
    services/{annotation/, database/, playback/, sync/, ...}
    components/, hooks/, store/, types/, utils/, __tests__/
  e2e/tests/
```

`environment.ts` selects and initializes native or web `AppService` implementations. `BaseAppService` holds shared operations while adapters supply platform behavior. That demonstrates platform substitution concretely, but the base service also carries many capabilities and platform flags. For Recount, smaller interfaces supplied by a composition root are a better fit than copying this broad inheritance surface. [Environment selection](https://github.com/readest/readest/blob/0e609a0991ddce97794fb9a2fe76ca456fb544ea/apps/readest-app/src/services/environment.ts), [base service](https://github.com/readest/readest/blob/0e609a0991ddce97794fb9a2fe76ca456fb544ea/apps/readest-app/src/services/appService.ts), [native service](https://github.com/readest/readest/blob/0e609a0991ddce97794fb9a2fe76ca456fb544ea/apps/readest-app/src/services/nativeAppService.ts)

The native library registers commands and lifecycle behavior. Its second-instance callback focuses `main` and forwards launch arguments through an event. On macOS, closing the main window hides it, while a dock reopen restores, shows, focuses, and unminimizes it. This illustrates why “one window” still requires explicit reopen/focus policy. The platform details belong with window lifecycle, not every caller. [Application library](https://github.com/readest/readest/blob/0e609a0991ddce97794fb9a2fe76ca456fb544ea/apps/readest-app/src-tauri/src/lib.rs)

LocalSend groups command handlers, events, identity, and running-service state under one capability directory. Tests use a different convention from Cap/Yaak: frontend tests are grouped under `src/__tests__`, and browser scenarios under `e2e/tests`. This is evidence of variation, not a reason to override Recount's preference for focused tests beside source. [LocalSend module](https://github.com/readest/readest/blob/0e609a0991ddce97794fb9a2fe76ca456fb544ea/apps/readest-app/src-tauri/src/localsend/mod.rs), [frontend test tree](https://github.com/readest/readest/tree/0e609a0991ddce97794fb9a2fe76ca456fb544ea/apps/readest-app/src/__tests__), [E2E tree](https://github.com/readest/readest/tree/0e609a0991ddce97794fb9a2fe76ca456fb544ea/apps/readest-app/e2e/tests)

**Reading path:** `environment.ts` → `appService.ts` and a few native overrides → LocalSend module → main-window events in `lib.rs`.

## EcoPaste: a compact window-owner example

EcoPaste's native window command wrappers delegate to a `window` module. That module owns window labels and lifecycle operations, including showing an existing window or rebuilding a missing one, restoring geometry, platform delegation, and visibility events. The application library handles composition, single-instance integration, and delegates close-request handling to the window module. [Window commands](https://github.com/EcoPasteHub/EcoPaste/blob/5139d30b0f4c1309356a9b308c05092f1038bc9b/src-tauri/src/commands/window.rs), [window module](https://github.com/EcoPasteHub/EcoPaste/blob/5139d30b0f4c1309356a9b308c05092f1038bc9b/src-tauri/src/window/mod.rs), [application library](https://github.com/EcoPasteHub/EcoPaste/blob/5139d30b0f4c1309356a9b308c05092f1038bc9b/src-tauri/src/lib.rs)

This is the closest structural comparison for Recount's `MainWindow`: an owner with meaningful operations can hide existence checks and lifecycle details from callers. The thin command layer exists because commands cross Tauri's transport boundary; it does not imply that Recount should extract each local helper. EcoPaste's richer idle-destruction and platform behavior are outside Recount's current single-window requirements.

## Proposed lessons for Recount

1. **Make window intent one operation.** Consider `openOrFocus()` owning existence checks, minimized restoration, showing, focusing, creation serialization, and cleanup. A caller-facing `hasWindow()` can become unnecessary. This is a proposal; these apps use differing lifecycle policies.
2. **Group by ownership and behavior.** Keep dashboard, tracker, and cross-process desktop infrastructure distinct. A few cohesive modules such as `main-window.ts`, `dashboard-process.ts`, and capability IPC contracts are easier to navigate than either an enormous entry point or one helper per file.
3. **Keep sender/receiver vocabulary together.** Cap's generated bridge and Yaak's colocated bindings demonstrate ways to prevent drift. Recount's existing Effect schemas and operation definitions can remain the source of truth; no new generator is required merely to imitate Rust projects.
4. **Keep shared code's execution context explicit.** Recount's desktop `src/shared/` is desktop infrastructure. Shared browser UI still needs host-safe interfaces; moving an Electron dependency into `shared/` does not make it browser-safe.
5. **Extract when a concern has meaningful policy.** A readiness module, window owner, or capability contract earns a boundary. A forwarding helper or alias alone usually does not. Cap's large library and Readest's broad base service show that folder names cannot substitute for bounded responsibilities.
6. **Keep the agreed test convention.** Focused source tests remain colocated; collaboration or full-app scenarios get a dedicated test home. Other repositories demonstrate options, not a universal Tauri requirement.

The useful borrowing is about boundaries and operation names. It does not require migrating Recount to Tauri, changing its independent tracker lifetime, or copying upstream capture code.
