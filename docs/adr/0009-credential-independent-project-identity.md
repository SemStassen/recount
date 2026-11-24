---
status: accepted
---

# Credential-independent Project identity

Imported Projects remain ordinary editable Projects. A separate Project Link records their upstream identity independently of the credentials. Replacing or disconnecting an Integration must not lose that identity or make repeat imports create duplicate Projects.

Within a Workspace, identity consists of the Provider, provider-defined External Scope and external project ID. Linear uses its organization ID. Float uses the fixed External Scope `float` because its API exposes no account ID and project IDs span accounts. Early uses the fixed External Scope `early` because its activity IDs span accounts. Toggl and Harvest use the ID of the Toggl workspace or Harvest account that the import reads. Do not infer uniqueness from ID shape or use a credential ID as External Scope.

Pair Projects and external identities one-to-one within a Workspace. This preserves origin without requiring reconciliation between several upstream sources. Billing and time exports use separate downstream relationships.

- Repeat imports skip linked identities and preserve local edits.
- Project creation and relationship insertion share the import transaction. A failure rolls back the import. A link is its own Sync Command (`LinkClient`, `LinkProject`), so the Command Log holds it and the app can link records by hand with the same Command.
- Serialize imports for one Workspace and External Scope. Uniqueness alone cannot prevent duplicate Clients created before their Project links. A Client link can also move to another Client.
- Disconnect preserves Projects and relationships. Project deletion removes its relationship, so a later import creates a new copy.

The relationship records provenance, not synchronization. A screen for linking existing records, unlinking and field sync remain deferred. Current execution lives in [Import Operations](../../packages/runtime-server/src/capabilities/import/import-operations.ts).
