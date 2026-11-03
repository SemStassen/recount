---
status: accepted
---

# Credential-independent Project identity

Imported Projects remain ordinary editable Projects. A separate relationship records their upstream identity independently of connection credentials. Replacing or deleting a Connected Integration must not lose that identity or make repeat imports create duplicate Projects.

Within a Workspace, identity consists of the Provider, provider-defined source scope and external project ID. Linear uses its organization ID. Float uses the fixed scope `float` because its API exposes no account ID and project IDs span accounts. Early uses the fixed scope `early` because its activity IDs span accounts. Toggl uses the fixed scope `toggl` because one import reads all Toggl workspaces of the user and Toggl IDs span workspaces. Do not infer uniqueness from ID shape or use a credential ID as source scope.

Pair Projects and external identities one-to-one within a Workspace. This preserves origin without requiring reconciliation between several upstream sources. Billing and time exports use separate downstream relationships.

- Repeat imports skip linked identities and preserve local edits.
- Project creation and relationship insertion share the import transaction. A failure rolls back the import.
- Serialize imports for one Workspace and source scope. Uniqueness alone cannot prevent duplicate Clients created before their Project links. A Client link can also move to another Client.
- Disconnect preserves Projects and relationships. Project deletion removes its relationship, so a later import creates a new copy.

The relationship records provenance, not synchronization. Selection, linking existing Projects and field sync remain deferred. Current execution lives in [integration Operations](../../packages/runtime-server/src/capabilities/integrations/integration-operations.ts).
