---
status: accepted
---

# Credential-independent Project identity

Imported Projects are ordinary Projects that users can edit. Their upstream identity is in a separate relationship. Within a Workspace, the key of this relationship is the Provider, the provider-defined source scope (for Linear, the organization ID; for Float, the fixed value `float`, because Float has no account ID in its API and its IDs are unique across Float accounts) and the external project ID. A Connected Integration supplies credentials, not identity. If a user replaces or deletes it, the relationship stays. Thus a repeat import does not make duplicate Projects. Do not infer uniqueness from the shape of an ID. Do not use a credential ID as source scope.

Within a Workspace, the pairing is one-to-one. An external identity maps to a maximum of one Project. A Project maps to a maximum of one external identity. Thus repeat imports and Project origin stay clear, and fields from different sources need no reconciliation. Billing and time exports are separate downstream relationships.

- A repeat import skips linked identities, so local edits stay.
- Project creation and relationship insertion use one transaction. Database uniqueness rejects concurrent duplicates. A failure rolls back the whole import.
- A disconnect keeps Projects and relationships.
- When a user deletes a Project, its relationship is also deleted. A later import then creates a new copy.
- Imported Clients follow the same rules, with their own relationship to the upstream client ID. An imported Project joins the Client that is linked to its upstream client. If there is no such Client, the import creates it and the relationship. The import does not match Clients by name, because a user can rename a Client.

The relationship records provenance. It does not sync. Selection, links to existing Projects and field sync are deferred.
