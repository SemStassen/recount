# Sync

Domain-agnostic Sync contracts, client outbox engine and server Command Log dispatch ([ADR-0012](../../docs/adr/0012-one-write-path-through-the-command-log.md)). Do not add domain entities, SQL, HTTP, Electron or React here.

- [`./contract`](src/contract/index.ts): `commandEnvelope`, `deterministicCommandId` and `makeCommandOutcome` with open wire decoding for unknown rejection tags.
- [`./client`](src/client/index.ts): `makeCommandOutbox`, which serializes pushes per Workspace and retries only unknown transport outcomes.
- [`./server`](src/server/index.ts): `CommandLog`, `WorkspaceActorVerifier` and `makeCommandDispatcher`, which re-checks Workspace authority inside the transaction, appends to the Command Log once per Command ID and detects payload conflicts.
