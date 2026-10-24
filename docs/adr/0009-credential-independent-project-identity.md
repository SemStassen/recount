---
status: accepted
---

# Credential-independent Project identity

Imported Projects are ordinary editable Projects. Their upstream identity lives in a separate relationship keyed within a Workspace by Provider, provider-defined source scope (Linear: organization ID) and external project ID. A Connected Integration supplies credentials, not identity: replacing or deleting it keeps the relationship, so a repeat import never duplicates Projects. Never infer uniqueness from ID shape or use a credential ID as source scope.

Pairing is one-to-one within a Workspace: an external identity maps to at most one Project and a Project to at most one external identity. This keeps repeat imports and Project origin unambiguous without reconciling fields across sources. Billing and time exports are separate downstream relationships.

Repeat imports skip linked identities, preserving local edits. Project creation and relationship insertion share one transaction; database uniqueness rejects concurrent duplicates and a failure rolls back the whole import. Disconnecting keeps Projects and relationships; deleting a Project deletes its relationship, so a later import creates a new copy. The relationship records provenance, not sync: selection, linking existing Projects and field sync are deferred.
