# Domain

Runtime-agnostic schemas, policy, Commands, capability operations and repository ports ([architecture](../../docs/architecture.md)). Do not add the database, transport, Electron, provider SDKs or browser state.

The `index.ts` of each capability is its public interface. Its `ports.ts` holds the executor-facing contracts and row codecs. [Project](src/project/index.ts) is the reference capability. Its operations serve RPC and Linear imports. [Workspace](src/workspace/index.ts) shares update operations. The server owns creation. [Workspace Invitations](src/workspace-invitation/index.ts) share only entities and pure rules. [Connections](src/connections/index.ts) holds the browser-safe provider vocabulary. [Imports](src/imports/index.ts) holds the link schemas and the import plan.

[Runtime-server tests](../runtime-server/tests) test workflows with real adapters. Entity rules have tests next to their files.
