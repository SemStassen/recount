---
status: accepted
---

# Credential-independent Project identity

Imported Projects are ordinary Projects that users can edit. Their upstream identity is in a separate relationship. Within a Workspace, the key of this relationship is the Provider, the provider-defined source scope (for Linear, the organization ID; for Float, the fixed value `float`, because Float has no account ID in its API and its IDs are unique across Float accounts) and the external project ID. A Connected Integration supplies credentials, not identity. If a user replaces or deletes it, the relationship stays. Thus a repeat import does not make duplicate Projects. Do not infer uniqueness from the shape of an ID. Do not use a credential ID as source scope.

Within a Workspace, the pairing is one-to-one. An external identity maps to a maximum of one Project. A Project maps to a maximum of one external identity. Thus repeat imports and Project origin stay clear, and fields from different sources need no reconciliation. Billing and time exports are separate downstream relationships.

- A repeat import skips linked identities, so local edits stay.
- Project creation and relationship insertion use one transaction. A failure rolls back the whole import.
- Imports from one source scope in a Workspace run one at a time. A second Import waits for the first to commit, then skips what the first linked. Database uniqueness alone cannot do this: the Import creates the Client before its link, and a Client link can move to a different Client.
- A disconnect keeps Projects and relationships.
- When a user deletes a Project, its relationship is also deleted. A later import then creates a new copy.

The relationship records provenance. It does not sync. Selection, links to existing Projects and field sync are deferred.
