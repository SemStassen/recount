# Time zones

Separate **when something happened** (an instant) from **which clock and calendar a person views it in** (a zone).

## Values and their jobs

| Value | Meaning | Use it for | Do not use it for |
| --- | --- | --- | --- |
| `DateTime.Utc` | One exact instant | A Time Entry's start and stop, transport, and domain rules | A selected calendar day or a user's wall-clock input |
| `DateTime.Zoned` | An instant interpreted in a time zone | Calendar navigation, local day bounds, and display in the calendar's chosen zone | A second stored copy of a Time Entry's start or stop |
| `Duration` | Elapsed time | A 15-minute step, an entry's length, or a 24-hour elapsed limit | “Tomorrow” or “the end of this calendar day” |
| Epoch milliseconds | A primitive encoding of an instant | The encoded `DateTimeUtcFromMillis` form fields | A date-only value such as a birthday |
| A calendar date | A year, month, and day, without an instant or zone | Choosing which day the calendar shows | Identifying the instants within that day before choosing a zone |

`DateTime.setZone(instant, zone)` keeps the same `epochMilliseconds`. It changes only how the instant is read. A named zone such as `Europe/Amsterdam` has daylight-saving rules. A fixed offset such as `+01:00` does not represent that region for the whole year. [Effect DateTime reference](https://effect.website/docs/v4/data-types/datetime)

A date-only value has no zone. Choose a zone when you must turn that date into an interval of instants. Recount represents the focused calendar day as a `DateTime.Zoned` at its midnight.

## Names in code

- Use `Utc` and `Zoned` where values with different time semantics meet or cross a boundary: `nowUtc`, `focusedDay` in `calendarSelectionAtom`, and layout fields such as `startUtc`. In short callbacks and typed props, names such as `day` and `time` are sufficient. The `DateTime.Zoned` type gives the detail.
- Name numeric timestamp units explicitly, such as `selectedStartedAtMillis` or `developerClockOffsetMillisAtom`. A number does not carry a time zone.
- Use `Zone` for a `DateTime.TimeZone` value, such as `calendarZone`. `Zoned` describes a `DateTime` value with a zone attached, not the zone object itself.
- Keep domain and schema field names such as `startedAt` and `stoppedAt`. Their schema defines the type. The suffix helps at local conversion and display seams.

## Recount's current rule

Time Entries store exact instants as `DateTime.Utc` in the [domain schema](../../packages/domain/src/time-entry/time-entry.ts). The database edge uses `DateTimeUtcFromDate` in the [row schema](../../packages/runtime-server/src/capabilities/time-entry/time-entry-row.ts). The [time-entry form](../../packages/app-ui/src/features/time-entries/time-entry-editor/time-entry-form-fields.tsx) stores epoch milliseconds, with `DateTimeUtcFromMillis` as its form schema. Its time pickers show and choose `DateTime.Zoned` values in the form's zone. Convert at these edges.

A Spend's period is two calendar dates, its first and last day (`CalendarDate`). Allocation turns them into instants in the Workspace Time Zone, from midnight of the first day to midnight after the last, so every Admin sees the same month. Billing and reports draw their day bounds in that zone too; tracking and the calendar keep each person's zone.

The [calendar selection](../../packages/app-ui/src/features/time-entries/calendar/calendar-state.ts) holds a `focusedDay: DateTime.Zoned`. Visible days and ranges are derived from it and the calendar day count setting. The focused day's zone is the calendar's current display zone. The browser zone supplies the initial value today. Calendar views, “Today,” and the time-entry picker must use `focusedDay.zone`, rather than independently asking for the device zone. The background suggestions and the review reminder of the desktop app use the same zone to find days. The calendar sends this zone to the main process with the active Workspace.

```ts
const startedAtUtc = entry.startedAt;
const startedAtZoned = DateTime.setZone(startedAtUtc, focusedDay.zone);
const label = formatTimeWithMinutes(startedAtZoned);
```

## Calendar days versus elapsed time

Use calendar-aware day bounds in the selected zone. A daylight-saving change can make a local day 23 or 25 elapsed hours.

```ts
const { start: dayStartZoned, end: dayEndZoned } = zonedDayBounds(focusedDay);
const slots = instantsEvery(dayStartZoned, dayEndZoned, Duration.minutes(15));
```

`dayEndZoned` is **23:59:59.999 in the selected zone**. `instantsEvery` includes its end when a step lands on it, so the last 15-minute start choice is 23:45. Keep the end as a zoned instant. A fixed 24-hour duration makes choices outside the selected day on DST transitions. Stop choices are the 15-minute steps of the day, counted from its start, in the 24 elapsed hours after the selected start. Use `DateTime.addDuration` to make them across calendar-day and DST boundaries.

When you need the next date's start, use [addCalendarDays(dayStartZoned, 1)](../../packages/app-ui/src/lib/utils/date-time.ts), not `DateTime.addDuration(dayStartZoned, Duration.hours(24))`. This date-based helper returns the target day's start rather than preserving the original clock time. It normalizes after calendar addition: a skipped midnight can resolve today's start to 01:00, which must not carry into the following date. Use Effect's `DateTime.add` directly when preserving a local clock time is intended. `zonedDayBounds` derives its inclusive end by subtracting one millisecond from that next start, preserving a repeated final hour. For an exclusive range such as suggestion generation, use its `end.epochMilliseconds + 1`. Conversely, do not use calendar-day addition to measure an elapsed 24-hour limit.

## Formatting

Call [formatTimeWithMinutes](../../packages/app-ui/src/lib/utils/date-time-format.ts) with a `DateTime.Zoned`. It formats in the value's attached zone. Zone the UTC instant at the view boundary, using the calendar's chosen zone. Day headings already receive a zoned date and use that same zone. Whole-hour labels on the [time axis](../../packages/app-ui/src/features/time-entries/calendar/calendar-time-grid.tsx) use `formatHour(hour)` instead: it formats a clock hour as `1 pm` without a date or zone.

Do not use an implicit browser-local formatter for calendar content. It may look correct while the calendar preference is “Browser,” then disagree with the selected day when a named zone is chosen. `DateTime.formatLocal` is appropriate only for UI that explicitly promises the device's current zone, independent of the calendar preference.

On a fall-back day, the [time-entry picker](../../packages/app-ui/src/features/time-entries/time-entry-editor/time-entry-form-fields.tsx) keeps both occurrences as different instant values. Repeated local times show their UTC offset in the picker and calendar labels. Ordinary clock labels stay compact.

## Wall-clock input is a separate case

A typed local time such as “09:00 on 25 October” is not yet an instant. It needs a calendar date, a named zone, and, during a repeated or skipped hour, an explicit resolution policy. Do not parse a `datetime-local` string as UTC or apply `DateTime.setZone` to an already-created instant and assume that reinterprets the original wall time. [HTML `datetime-local` values contain no zone](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/datetime-local).

The [time picker](../../packages/app-ui/src/components/time-combobox.tsx) offers resolved instants as `DateTime.Zoned` values. Typed text becomes instants through [time text](../../packages/app-ui/src/lib/time-text.ts), with this policy:

- A typed local time resolves in the zone of the given day or time: on that date (Started at, Reminder time), or at its first occurrence after that time, which can be on a later date (Stopped at).
- A repeated local time (overlap) gives both instants. The picker shows each one with its UTC offset.
- A skipped local time (gap) does not occur on that date. After a time, it occurs on the next date.
- A typed duration adds elapsed time, so "2h" is two real hours across a clock change.

A clock time without a date, such as the review reminder time, is not an instant. Its picker uses a day in a fixed UTC offset, so each clock time occurs exactly once.

## A zone preference (not built yet)

This section is a deferred design, not current setup guidance. Retain it here until a durable tracker owns the proposal.

Persist `browser` or an IANA zone ID, not a numeric offset. Resolve `browser` with `DateTime.zoneMakeLocal()` at the UI edge. The selected day already has the zone. Keep it the only source. Do not add a display-zone value that can become different. On a zone change, keep the selected year-month-day and read it again in the new zone, because `DateTime.setZone` alone keeps the instant and can change the date. Test normal, spring-forward and fall-back days in a named zone, independent of the machine's zone.

Calendar projection and clock-change geometry: [calendar reference](../../packages/app-ui/src/features/time-entries/calendar/README.md#projection-and-card-geometry).
