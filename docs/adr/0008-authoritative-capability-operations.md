---
status: accepted
---

# Authoritative capability operations, independent of caller intent

Project imports exposed a mismatch: command handlers owned domain behavior, while a second caller needed that behavior without manufacturing per-Project caller intent. Adding a separate `ProjectCreation` workflow solved reuse but fragmented Project's write interface. We choose one cohesive public operation interface per capability's write responsibilities, rather than separate command-handler and derived-work execution paths. This refines [ADR-0002](0002-command-side-repositories-and-runtime-owned-reads.md) and [ADR-0004](0004-command-applicability-and-schema-construction-vocabulary.md).

Commands remain data representing caller intent, including once-materialized defaults and stable IDs. Execution entrypoints decode transport values, materialize Commands, and adapt their values into canonical operation arguments. Derived internal actions construct canonical domain values directly and invoke those same operations. A forwarding-only command-handler layer is unnecessary. Domain operations need not be generic CRUD or accept complete entities; their inputs follow the actual domain action.

Operations own their capability's action-specific authorization, invariants, reference checks, and atomic writes through narrow repository ports. The runtime establishes trusted actor and Workspace scope and supplies adapters. Cross-capability writes invoke the owning public operation; internal calls neither bypass policy nor manufacture elevated authority. Intent provenance is not permission. Read-only collaboration through an intentionally exposed command-side port remains valid when the consuming capability owns the decision.

Capability dependencies remain acyclic. A use case requiring coordination in both directions belongs above the capabilities it coordinates, not in mutually dependent operations. Nested operations participate in the outer `Transaction` scope: successful inner work cannot commit independently, and an escaping failure rolls back the composed writes. Provider IO and server-specific coordination remain runtime-owned.

Project was the first implementation: `ProjectOperations` owns create/update/delete and accepts canonical Project, ID, and Patch values. Its RPC entrypoints adapt materialized Commands; integration imports invoke the same creation operation. Client, Activity, Time Tracking, and Workspace updates now use the same shared operation pattern without forwarding command handlers. Time Tracking's action inputs omit actor-owned membership; its operations derive ownership from the trusted actor. Workspace creation and Integration operations remain server-owned and also accept domain arguments rather than Commands. The future executor may adapt the same Commands into the same operations with its own adapters; [ADR-0003](0003-defer-optimistic-runtime-preserve-command-seam.md) still defers prediction, delivery, and reconciliation.
