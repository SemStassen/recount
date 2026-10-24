---
status: accepted
---

# Authoritative capability operations, independent of caller intent

Each capability has one public operation interface for its writes, rather than separate command-handler and derived-work paths. Commands stay data describing caller intent. Entry points decode transport values, materialize Commands and adapt them into canonical operation arguments; derived internal actions (such as integration imports creating Projects) construct domain values and call the same operations. Operation inputs follow the domain action, not generic CRUD or whole entities: Time Tracking derives ownership from the trusted actor instead of accepting it.

Operations own their capability's authorization, invariants, reference checks and atomic writes through narrow repository ports. The runtime establishes the trusted actor and Workspace scope and supplies adapters. Cross-capability writes call the owning operation; internal calls neither bypass policy nor gain elevated authority. Read-only collaboration through an exposed lookup port is fine when the consuming capability owns the decision.

Capability dependencies stay acyclic; coordination needed in both directions lives above the capabilities. Nested operations join the outer `Transaction`. Provider IO and server-specific coordination stay in the runtime.
