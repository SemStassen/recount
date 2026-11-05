---
status: accepted
---

# Postgres enforces Workspace isolation

Before this decision, each repository filtered by `workspace_id` by hand. A missed filter read or changed another Workspace's rows, and only review could catch it. Composite foreign keys already blocked references across Workspaces. Nothing blocked reads.

Postgres row-level security now enforces isolation. A policy on each Workspace-scoped table compares `workspace_id` with the `app.workspace_id` setting. The application connects as a role that cannot bypass policies. A statement without a scope sees no Workspace rows and cannot write them. A missed scope therefore fails, and it never leaks.

Repositories do not filter by Workspace. A lookup whose key is the Workspace, such as the Workspace row or its billing settings, still names its key. Writes still set `workspace_id` from the trusted actor. The policy's `WITH CHECK` rejects any other value.

## Scopes

A [`DatabaseScope`](../../packages/db/src/database-scope.ts) sets one setting and clears the others:

- **Workspace** (`app.workspace_id`): all Workspace data.
- **User** (`app.user_id`): reads only. The User's memberships and their Workspaces.
- **Workspace invitation** (`app.workspace_invitation_id`): reads only. One invitation and the name of its Workspace.

`workspaceExecutionLayer` binds its `Database` to the verified `WorkspaceActor`'s scope. Services capture that `Database` when they are built, as they capture the actor ([ADR-0005](0005-request-scoped-workspace-execution.md)). `userExecutionLayer` binds no scope.

A few steps choose their scope with `withDatabaseScope`. Each one is a check or a read that spans Workspaces:

- The `WorkspaceActor` resolver checks the membership in the scope of the requested Workspace.
- The Workspace list reads in the User scope.
- A Session names its last active Workspace in the scope of that Workspace.
- The invitation link reads in the invitation's scope.
- Accepting an invitation reads its Workspace in the invitation's scope, then runs in that Workspace's scope.
- Creating a Workspace runs in the new Workspace's scope.

## Connections

Hyperdrive pools connections per transaction and resets them on return. Thus a setting lives only inside one transaction:

- In a transaction, the first statement of each scope sets the scope. This adds one round trip.
- A statement outside a transaction runs in a transaction of its own. This adds three round trips. Group the statements of a read in one transaction when the latency matters.

Hyperdrive caches query results by query text. A policy changes the rows that the same text returns, so the cache could serve one Workspace's rows to another. Do not turn on Hyperdrive caching.

## Consequences

- A new table needs a policy, or an entry in the list of global tables. [A schema test](../../packages/db/tests/row-level-security.test.ts) fails otherwise.
- The PlanetScale `postgres` role has `BYPASSRLS`. The application roles of production and previews inherit `pg_read_all_data` and `pg_write_all_data` instead. Migrations run as `postgres`, which owns the tables.
- Local development connects as an `application` role, and tests run as one. A superuser bypasses policies. Tests inspect the rows of every Workspace with `asDatabaseOwner`.
