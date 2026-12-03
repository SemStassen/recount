# Schema naming

Name database objects in lowercase `snake_case`.

| Object               | Pattern                  |
| -------------------- | ------------------------ |
| Primary key          | `<table>_pkey`           |
| Foreign key          | `<table>_<columns>_fkey` |
| Unique constraint    | `<table>_<columns>_key`  |
| Unique index         | `<table>_<columns>_key`  |
| Non-unique index     | `<table>_<columns>_idx`  |
| Check                | `<table>_<rule>_check`   |
| Exclusion constraint | `<table>_<columns>_excl` |

For partial or expression indexes, use the business rule in place of columns, for example: `workspace_invitations_one_pending_per_email_idx`.

## Primary keys

- A table whose rows have an identity of their own has the generated `id` from `primaryIdColumn()`: an owner can have several rows, or other rows refer to them (`time_entries`, `hourly_rates`). It keeps the `id` even when a unique key also identifies a row.
- A table with at most one row per owner, which only adds to that owner, takes the owner's ID as its primary key and has no `id`: settings (`user_preferences.user_id`, `billing_settings.workspace_id`) and extensions (`project_budgets.project_id`, `project_links.project_id`, `integration_credentials.integration_id`). When an owner can later have several rows, add an `id` then.

## Workspace isolation

- A workspace-scoped table has a non-null `workspace_id` foreign key to `workspaces(id)`.
- A relationship between workspace-scoped tables includes `workspace_id` in its foreign key: `(parent_id, workspace_id)` references the parent `(id, workspace_id)`.
- Each workspace-scoped table that another workspace-scoped table references exposes `UNIQUE (id, workspace_id)`, named `<table>_id_workspace_id_key`.
- Use the composite foreign key instead of a separate foreign key on the parent ID. References to global tables use their ordinary foreign key.

## Enums

- A `pgEnum` over a kernel literal set takes its values from the set: `pgEnum("weekday", Weekday.literals)`. Postgres keeps the order, so reordering the set needs a migration.
- db imports only kernel, so it spells the values of a domain-owned status itself. Typed inserts check the domain values against the column.
