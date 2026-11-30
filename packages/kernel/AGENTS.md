# Kernel

IDs, primitives, actor facts, the `Transaction` and `AfterCommit` ports, the Command and Operation builders in [command.ts](src/command.ts) ([write path](../../docs/architecture.md#write-path)), and cross-capability errors (`AuthorizationError`, `WorkspaceAccessDeniedError`, `WorkspaceBusyError`, `IdempotencyConflictError`, `IdempotencyExpiredError`, `TooManyRequestsError`). Domain and protocol share them. Actors are facts that a runtime established. They are not authority from a payload. Keep this package browser-safe. Do not add database, HTTP, Electron or provider code. Start at [index.ts](src/index.ts).

A value object enters the kernel only when two or more capabilities, or a package outside domain (protocol, host, desktop), need it. Its name has no entity word (`TimeRange`, not `TimeEntryInterval`). One file holds its schema, the codecs that several packages use, and its functions, with a test beside it. It imports only `effect`. Do not add shared helper files.
