# Domain

Runtime-agnostic schemas, policy, Commands, capability operations and repository ports ([architecture](../../docs/architecture.md)). Database, transport, Electron, provider SDKs and browser state stay out.

Each capability's `index.ts` is its public interface and `ports.ts` its executor-facing contracts and row codecs. [Project](src/project/index.ts) is the reference capability: its operations serve both RPC and Linear imports. [Workspace](src/workspace/index.ts) shares update operations, while creation is server-owned. [Workspace Invitations](src/workspace-invitation/index.ts) share only entities and pure rules. [Integrations](src/integrations/index.ts) holds browser-safe provider and relationship schemas.

Workflows are tested with real adapters in [runtime-server tests](../runtime-server/tests); entity rules are tested beside their files.
