# Sync

Domain-agnostic Sync wire contract ([ADR-0012](../../docs/adr/0012-one-write-path-through-the-command-log.md)). Do not add domain entities, SQL, HTTP, Electron or React here.

- [`./contract`](src/contract/index.ts): `commandEnvelope`, `makeCommandOutcome`, `UnknownRejection` and `CommandFailedError`.
