# Capability modules

`@recount/modules` owns runtime-agnostic domain schemas, policy, Commands, shared command workflows, and command-side repository ports. Read the [architecture guide](../../docs/module-and-runtime-architecture.md) before changing their placement or dependencies.

## The intended client/server seam

Shared command workflows depend on contracts supplied through Effect Layers. The server provides adapters today; a future client runtime is intended to provide its own adapters and reuse the workflow. Preserve that seam while keeping prediction, delivery, queues, and reconciliation deferred under [ADR-0003](../../docs/adr/0003-defer-optimistic-runtime-preserve-command-seam.md).

Database, HTTP, Electron, provider SDKs, browser state, and concrete runtime adapters live outside this package. Pure row schemas/codecs may describe a port's data without importing a database SDK. [Runtime-server](../runtime-server/README.md) owns SQL implementations, caller-facing queries, and server-only orchestration; [protocol](../protocol/README.md) owns wire contracts.

## Entry points and examples

Each capability's `index.ts` is its consumer interface. Where provided, `composition.ts` exposes the ports, row codecs, and Layers a runtime assembles. The [package manifest](package.json) defines the supported subpaths. Sharing a service token across those entry points preserves one service identity. Cross-capability imports use public entry points; internal imports remain relative.

- [Project](src/project/index.ts) demonstrates entity/Patch construction and [shared load-decide-write behavior](src/project/command-handlers.ts), including Client lookup through its public port.
- [Time-tracking](src/time-tracking/index.ts) separates interval entities, policy, Commands, and its repository interface. Existing symbols use `TimeEntry`; the capability is `TimeTracking`.
- [Project composition](src/project/composition.ts) demonstrates the runtime assembly surface.

Commands contain caller intent, not caller-supplied authority. Defaults materialize once at an intent seam; system-derived entities use their constructors directly. See [ADR-0004](../../docs/adr/0004-command-applicability-and-schema-construction-vocabulary.md).

## Verification

[Runtime integration tests](../runtime-server/tests) exercise shared workflows with concrete adapters, including [Client/Project assignment](../runtime-server/tests/client/archive-and-assignment.test.ts). This package currently has no separate test command. Run relevant runtime tests and `vp check`; full verification is `vp run ready`. Keep isolated tests beside the file and multi-file tests beside `src` under `tests`, following root instructions.
