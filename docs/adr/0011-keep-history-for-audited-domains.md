---
status: accepted
---

# Keep an append-only history for audited domains

Date: 2026-10-21.

## Context

Recount stores current rows and edits them in place. For most entities that is all anyone needs. Time is different: people bill from it, so "why did Tuesday go from 7h to 6h?" and "who moved this to another client?" need an answer, and a disputed invoice needs a trail. Timesheets and billing will need the same.

Full event sourcing would give that history but makes events the source of truth: every read model is rebuilt from events, and every command is written as a decision over folded state. Under the planned sync engine, writes are shared commands that run on the device and the server through repositories, so event-sourced entities would need their logic twice.

## Decision

- **Rows stay the source of truth.** Commands write rows through repositories, as everywhere else.
- **History is opt-in per domain.** A domain that needs an audit trail records a change next to each write. Time Tracking is the first; timesheets and billing are expected to follow. Projects, Clients and Activities don't keep one.
- **One append-only table.** `history_entries` holds every domain's changes: workspace, entity type and id, the member who made the change (null for imports), the change as JSON, and when. Payloads differ per domain, so separate tables would only add a typed id column, at the cost of a migration per domain and a union for any Workspace-wide view.
- **Written in the same transaction.** The kernel's `HistoryRepository` port appends; its implementation fills in the Workspace, member and time from the trusted actor and joins the caller's `Transaction`. A change and its history commit together.
- **The domain owns the vocabulary.** Each domain defines its changes as a Schema union (for Time Entries: started, stopped, recorded, project or activity changed, rescheduled, deleted) and decides which to record. An edit that changes nothing records nothing.
- **Reads are runtime-owned.** Queries read `history_entries` directly ([ADR-0002](0002-command-side-repositories-and-runtime-owned-reads.md)). A Time Entry's history is readable within its Workspace, including after deletion.
- **Existing data starts with one entry.** The migration gives each existing Time Entry one change recording its current state, with no member.

## Consequences

- History can't rebuild a row, and isn't meant to. Rows and history can only disagree through a write that bypasses the operation, which the repositories don't offer.
- Removing a Workspace Member is blocked by their history entries until member removal decides what audit records keep.
- Domains with stronger audit rules add them on top: timesheets reject or annotate edits after approval, and invoices are immutable snapshots with a history of status changes.

## Alternatives

- **Event sourcing per entity** (the first version of this ADR). It was built and works, but rows rebuilt from events conflict with shared device and server commands, and history was the only benefit Recount needed.
- **Database triggers.** They see row diffs, not intent, and they can't know which member acted without session variables on every connection.
- **A table per domain.** See above; reconsider for a domain whose history needs its own retention or volume.
