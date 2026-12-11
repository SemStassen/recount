---
status: accepted
---

# Invariants live on values

An invariant lives on the smallest value that can break it.

| Invariant | Lives in | The person sees |
| --- | --- | --- |
| Shape of one field | A check on the field schema, with a brand (`EmailAddress`, `MoneyAmount`) | An inline form error |
| A rule between fields | One value-object field that carries the check (`Spend.period`, `TimeEntry.interval: TimeRange`) | An inline form error |
| States that cannot coexist | Union variants (`WorkspaceMember`, `HourlyRateTarget`) | Nothing: the state cannot be built |
| Needs stored state or another entity | A transition or Operation that returns the entity or a `Schema.TaggedError` listed in `rejects` | A typed refusal |
| Uniqueness, foreign keys, in use | The database. The repository maps a violation to the owner's error | A typed refusal |

- An entity struct has no `.check` of its own. Spreading `.fields` drops a struct check, and Commands, forms, row codecs and protocol views all spread fields. A struct check then runs only where the whole schema happens to run, such as RPC encode, where one failure turns a whole list into a defect.
- Use a value object whole. A Patch replaces it whole, so a Command carries every value its rule reads and decodes or fails on its own. A Command that is valid when the client queues it stays valid when it is applied later.
- When the encoded side differs, compose with `Schema.decodeTo(ValueObject.Schema)`, so its check runs there too. A codec with several users sits beside the value object (row codecs use `TimeRange.FromDate`); a codec with one user lives with that user. A boundary that owns its JSON encoding (RPC, desktop IPC, desktop files) carries the plain value object through `Schema.toCodecJson`, and callers never encode by hand.
- A value object is not branded, so a literal `{ start, end }` typechecks without the check. The check guards the boundaries where data enters; it is not a proof inside the code.
- The database repeats what it can express as a check, unique index or foreign key. A row codec maps columns and adds no rule of its own.

## Why

A struct check across two fields runs at no trust boundary once anything spreads `.fields`, and a Patch that sends one end can only be judged against the stored entry. One value object that carries the check is decoded whole at every boundary, so the rule is stated once, and it has the same shape as `Spend.period`.

The value object is the kernel `TimeRange { start, end }`: from `start` up to but not including `end`, possibly empty. Time Entries, Work Suggestions, calendar days, query windows and calendar layout all use it, with its operations (`TimeRange.overlaps`, `TimeRange.subtract`, `TimeRange.contains`) beside it, so no layer maps between spellings of the same span. A field holding the thing's own span of work is called `interval` (Time Entry, Work Suggestion, calendar entry); a field holding a window or bounds is called `range` (a day, a query window, a layout piece). It is not called `Period`, because that collides with `Spend.period`, which is calendar days.

We rejected keeping the start and the end as separate fields with a typed error for a backwards interval. It keeps a typed error for a mistake the pickers already prevent, and a queued Command can still produce an invalid interval when applied to a newer Time Entry. We accept that two devices that edit different ends of one entry no longer merge: the later write sets the whole interval.

`Spend.period` stays its own value object. It is inclusive calendar days in the Workspace Time Zone, not two instants, so it changes for different reasons.

We keep `Schema.Struct` with functions over `Schema.Class` with methods. A Patch merge (`{ ...entity, ...patch }`) drops a prototype, variant transitions and rules over other entities are not methods of one instance, and projections are `Pick<Entity, ...>` objects that need functions anyway. Classes stay for `Schema.TaggedError`.

## Consequences

- Every producer builds Commands through the schema before it queues them: the app, the CLI and agents. A tool reports the schema's issues (path and message) as the error of that one call, never as a defect. Agents produce malformed input routinely, so they must get an answer they can correct.
- A malformed interval that still reaches `sync/push` fails the decode of the whole push. Only a client that skipped `Command.make` sends one.
- Custom checks do not show in JSON Schema, which tool schemas are built from. A value object states its check in a `description` annotation (put it before `.check`, or it is dropped), so the rule reaches every tool schema. The wire fixtures cover the check itself.
- A projection that reads a value object selects its columns as one nested object and decodes it with the value object's own codec (`TimeRange.FromDate`).
