---
status: accepted
---

# Credential-independent Project identity

Imported Projects are ordinary editable local Projects, not provider-owned records. Store their upstream identity in a separate relationship keyed within a Workspace by Provider, provider-defined source scope, and external project ID. A Connected Integration supplies credentials, not identity: replacing or deleting it must not erase the relationship or make a repeat import create another copy. Linear uses its organization ID as source scope; do not infer cross-account uniqueness from UUID shape or substitute a credential ID for a source namespace.

Choose one-to-one upstream pairing within a Workspace rather than many-to-many mappings: each external identity corresponds to at most one local Project, and each local Project has at most one upstream identity. This keeps repeat-import recognition and Project origin unambiguous without introducing field reconciliation between multiple sources. Billing and time exports are separate downstream relationships, not additional upstream origins.

Repeat import skips linked identities rather than overwriting local fields, preserving local edits. Project creation and relationship insertion share an atomic transaction; database uniqueness rejects concurrent duplicates, and failure rolls back the whole import. Disconnect preserves Projects and relationships, while deleting a local Project removes its relationship and permits a later import to create a new copy. The relationship records provenance, not an active synchronization contract; selection, linking existing Projects, sync field policies, and source migration handling remain deferred. See the [server runtime guide](../../packages/runtime-server/README.md#project-imports) for current execution behavior and [ADR-0008](0008-authoritative-capability-operations.md) for reuse of Project operations.
