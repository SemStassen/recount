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

- A table of entities has the generated `id` from `primaryIdColumn()`, even when a unique key also identifies a row.
- A settings table holds one row per owner, so the owner's ID is its primary key (`user_preferences.user_id`, `billing_settings.workspace_id`). It has no `id`.

## Workspace isolation

- A workspace-scoped table has a non-null `workspace_id` foreign key to `workspaces(id)`.
- A relationship between workspace-scoped tables includes `workspace_id` in its foreign key: `(parent_id, workspace_id)` references the parent `(id, workspace_id)`.
- Each workspace-scoped table that another workspace-scoped table references exposes `UNIQUE (id, workspace_id)`, named `<table>_id_workspace_id_key`.
- Use the composite foreign key instead of a separate foreign key on the parent ID. References to global tables use their ordinary foreign key.
