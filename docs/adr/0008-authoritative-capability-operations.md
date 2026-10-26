---
status: accepted
---

# Authoritative capability operations, independent of caller intent

Each capability has one public operation interface for its writes. It does not have separate paths for command handlers and derived work. Commands stay data that describe caller intent.

- Entry points decode transport values, materialize Commands, and adapt them into canonical operation arguments.
- Derived internal actions (for example, integration imports that create Projects) construct domain values and call the same operations.

Operation inputs follow the domain action, not generic CRUD or whole entities. For example, Time Tracking gets ownership from the trusted actor. It does not accept ownership as input.

Operations own the authorization, invariants, reference checks and atomic writes of their capability. They use narrow repository ports. The runtime sets the trusted actor and Workspace scope, and supplies the adapters. A write to another capability calls the owning operation. Internal calls do not bypass policy and do not get more authority. Read-only collaboration through an exposed lookup port is permitted if the consuming capability owns the decision.

Capability dependencies stay acyclic. Coordination that is necessary in both directions lives above the capabilities. Nested operations join the outer `Transaction`. Provider IO and server-specific coordination stay in the runtime.
