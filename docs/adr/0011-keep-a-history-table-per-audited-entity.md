---
status: accepted
---

# Keep a history table per audited entity

Date: 2026-10-21.

## Context

Recount stores current rows and edits them in place. For most entities that is all anyone needs. Time is different: people bill from it, so "why did Tuesday go from 7h to 6h?" and "who moved this to another client?" need an answer, and a disputed invoice needs a trail. Timesheets and billing will need the same.

Full event sourcing would give that history but makes events the source of truth: rows are rebuilt from events and every command is written as a decision over folded state. Under the planned sync engine, writes are shared commands that run on the device and the server through repositories, so event-sourced entities would need their logic twice.

## Decision

- **Rows stay the source of truth.** Commands write rows through repositories, as everywhere else.
- **History is opt-in per entity.** An entity that needs an audit trail gets its own history table. Time Entries are the first; timesheets and invoices are expected to follow. Projects, Clients and Activities don't keep one.
- **Typed before and after columns.** Following Linear's `IssueHistory`, a history row is one write: its kind (created, updated or deleted), the member who made it (null for imports), when, and a `from_`/`to_` column pair per tracked field, set only when that field changed. The database checks the shape, audits can query it ("entries moved off this Project last month"), and each table can sync to devices as its own collection.
- **One function decides what changed.** The domain compares the entity before and after a write, with null for "doesn't exist", and returns the history row or nothing. Every operation records history the same way, and an edit that changes nothing records nothing.
- **Written in the same transaction.** The entity's history repository fills in the Workspace, member and time from the trusted actor and joins the caller's `Transaction`. A change and its history commit together.
- **Snapshots, not references.** History keeps the ids a field held even after the referenced row is deleted, and it outlives its entity. Reads are runtime-owned queries ([ADR-0002](0002-command-side-repositories-and-runtime-owned-reads.md)), scoped to the Workspace.
- **Existing data starts with one row.** The migration gives each existing Time Entry one imported "created" row with its current values.

## Consequences

- History can't rebuild a row, and isn't meant to.
- Each audited entity costs a table and a migration. That is cheap for the handful of entities that need history; an entity whose history is better as free-form entries can use a JSON column instead, as Linear's `ProjectHistory` does.
- Removing a Workspace Member is blocked by their history rows until member removal decides what audit records keep.
- Entities with stronger audit rules add them on top: timesheets reject or annotate edits after approval, and invoices are immutable snapshots with a history of status changes.

## Alternatives

- **Event sourcing per entity.** It was built first and works, but rows rebuilt from events conflict with shared device and server commands, and history was the only benefit Recount needed.
- **One general history table with JSON changes.** It needs no migration per entity, but the database can't check or index the changes, and it doesn't map to per-entity sync collections.
- **Database triggers.** They see row diffs, not intent, and can't know which member acted without session variables on every connection.
