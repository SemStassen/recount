# Kernel

IDs, primitives, actor facts, the `Transaction` port, the Command builders (`WorkspaceCommand`, whose `lane` is `sync` or `action`, and `UserCommand`; each declares the `rejects` and the `success` of its Operation), and cross-capability errors (`AuthorizationError`, `WorkspaceAccessDeniedError`, `WorkspaceBusyError`, `TooManyRequestsError`). Domain and protocol share them. Actors are facts that a runtime established. They are not authority from a payload. Keep this package browser-safe. Do not add database, HTTP, Electron or provider code. Start at [index.ts](src/index.ts).

A value object enters the kernel only when two or more capabilities, or a package outside domain (protocol, host, desktop), need it. Its name has no entity word (`TimeRange`, not `TimeEntryInterval`). One file holds its schema, the codecs that several packages use, and its functions, with a test beside it. It imports only `effect`. Do not add shared helper files.
