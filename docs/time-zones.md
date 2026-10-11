# Time zones in Recount

Use this guide when adding time fields, calendar views, forms, or a time-zone preference. The core distinction is between **when something happened** and **which clock and calendar a person uses to view it**.

## Values and their jobs

| Value | Meaning | Use it for | Do not use it for |
| --- | --- | --- | --- |
| `DateTime.Utc` | One exact instant | A Time Entry's start and stop, timers, transport, and domain rules | A selected calendar day or a user's wall-clock input |
| `DateTime.Zoned` | An instant interpreted in a time zone | Calendar navigation, local day bounds, and display in the calendar's chosen zone | A second stored copy of a Time Entry's start or stop |
| `Duration` | Elapsed time | A 15-minute step, an entry's length, or a 24-hour elapsed limit | “Tomorrow” or “the end of this calendar day” |
| Epoch milliseconds | A primitive encoding of an instant | Combobox option values and the encoded `DateTimeUtcFromMillis` form fields | A date-only value such as a birthday |
| A calendar date | A year, month, and day, without an instant or zone | Choosing which day the calendar shows | Identifying the instants within that day before choosing a zone |

Adding a zone with `DateTime.setZone(instant, zone)` keeps the same `epochMilliseconds`; it changes how the instant is read. A named zone such as `Europe/Amsterdam` carries daylight-saving rules. A fixed offset such as `+01:00` does not stand in for that region year-round. [Effect DateTime reference](https://effect.website/docs/v4/data-types/datetime)

A date-only value is zone-free. Choose a zone when you need to turn that date into an interval of instants; Recount currently represents the focused calendar day as a `DateTime.Zoned` at its midnight.

## Names in code

- Use `Utc` and `Zoned` where values with different time semantics meet or cross a boundary: `nowUtc`, `focusedDay` within `calendarSelectionAtom`, and layout fields such as `startUtc`. In short callbacks and typed props, names like `day` and `time` are enough; the `DateTime.Zoned` type carries the detail.
- Name numeric timestamp units explicitly, such as `selectedStartedAtMillis` or `nowEpochSecondsAtom`. A number does not carry a time zone.
- Use `Zone` for a `DateTime.TimeZone` value, such as `calendarZone`. `Zoned` describes a `DateTime` value with a zone attached, not the zone object itself.
- Keep domain and schema field names such as `startedAt` and `stoppedAt`. Their schema defines the type; the suffix helps at local conversion and display seams.

## Recount's current rule

Time Entries store exact instants as `DateTime.Utc` in the [domain schema](../packages/modules/src/time-tracking/time-entry/shared.ts). The database edge uses `DateTimeUtcFromDate` in the [row schema](../packages/modules/src/time-tracking/time-entry/time-entry-row.ts). The [time-entry form](../packages/interface/src/features/time-tracking/time-entry-editor/time-entry-form-fields.tsx) uses epoch milliseconds as stable combobox values and `DateTimeUtcFromMillis` as its form schema. Convert at these edges; do not make every UI control hold a `DateTime` object.

The [calendar selection](../packages/interface/src/features/time-tracking/calendar/calendar-state.ts) combines a `focusedDay: DateTime.Zoned` and a `view`. Visible days and ranges are derived from these values. The focused day's zone is the calendar's current display zone. The browser zone supplies the initial value today. Calendar views, “Today,” and the time-entry picker must use `focusedDay.zone`, rather than independently asking for the device zone.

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

`dayEndZoned` is **23:59:59.999 in the selected zone**. `instantsEvery` includes its end when a step lands on it, so the last 15-minute start choice is 23:45. Keep the end as a zoned instant: replacing it with a fixed 24-hour duration would generate choices outside the selected day on DST transitions. Stop choices cover the 24 elapsed hours after the selected start in 15-minute steps; use `DateTime.addDuration` to generate them across calendar-day and DST boundaries.

When you need the next date's start, use [addCalendarDays(dayStartZoned, 1)](../packages/interface/src/lib/utils/date-time.ts), not `DateTime.addDuration(dayStartZoned, Duration.hours(24))`. This date-based helper returns the target day's start rather than preserving the original clock time. It normalizes after calendar addition: a skipped midnight can resolve today's start to 01:00, which must not carry into the following date. Use Effect's `DateTime.add` directly when preserving a local clock time is intended. `zonedDayBounds` derives its inclusive end by subtracting one millisecond from that next start, preserving a repeated final hour. For an exclusive range such as suggestion generation, use its `end.epochMilliseconds + 1`. Conversely, do not use calendar-day addition to measure an elapsed 24-hour limit.

## Formatting

Call [formatTimeWithMinutes](../packages/interface/src/lib/utils/date-time-format.ts) with a `DateTime.Zoned`. It formats in the value's attached zone. Zone the UTC instant at the view boundary, using the calendar's chosen zone. Day headings already receive a zoned date and use that same zone. Whole-hour labels on the time axis use `formatHour(hour)` instead: it formats a clock hour as `1 pm` without a date or zone.

Do not use an implicit browser-local formatter for calendar content. It may look correct while the calendar preference is “Browser,” then disagree with the selected day when a named zone is chosen. `DateTime.formatLocal` is appropriate only for UI that explicitly promises the device's current zone, independent of the calendar preference.

On a fall-back day, the [time-entry picker](../packages/interface/src/features/time-tracking/time-entry-editor/time-entry-form-fields.tsx) keeps both occurrences as distinct instant values. Repeated local times include their UTC offset in the picker and calendar labels; ordinary clock labels stay compact.

## Wall-clock input is a separate case

A typed local time such as “09:00 on 25 October” is not yet an instant. It needs a calendar date, a named zone, and, during a repeated or skipped hour, an explicit resolution policy. Do not parse a `datetime-local` string as UTC or apply `DateTime.setZone` to an already-created instant and assume that reinterprets the original wall time. [HTML `datetime-local` values contain no zone](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/datetime-local).

The current time-entry combobox avoids that conversion: it offers already-resolved instants and stores their epoch-millisecond values. If free-text local time entry is added, define its DST gap and overlap behavior before converting it to `DateTime.Utc`.

## When the calendar setting is added

- Store a preference such as `browser` or a named IANA zone ID. Resolve `browser` to `DateTime.zoneMakeLocal()` at the interface edge. Do not persist today's numeric UTC offset as the zone preference.
- Make the resolved zone the single source for the selected calendar day, navigation, “Today,” day bounds, entry labels, and picker labels. The selected day currently carries this zone; do not add an independent display-zone value that can drift from it.
- Decide what changing the preference does to the selected day. **Recommended:** keep the selected year-month-day and reinterpret it in the new zone. `DateTime.setZone(selectedMidnightZoned, newZone)` alone preserves the instant and may show a different date. The zone-switch action and preference persistence are not implemented yet.
- Test a normal day, a spring-forward day, and a fall-back day in a named zone. Do not make these tests depend on the machine's own zone.

The calendar offers day and Monday-to-Sunday week views. Day view uses a chronological elapsed-time axis: fall-back days have an extra row, spring-forward days omit the missing hour, and entries crossing a transition remain one continuous block. Repeated-hour labels include their UTC offsets. The same scale applies to the day view's Work Suggestions lane.

Week view draws a shared 24-hour wall-clock grid so ordinary clock times remain aligned between day columns. Skipped clock ranges are shaded as unavailable. Repeated ranges reserve separate horizontal lanes for each occurrence, labeled by UTC offset; overlaps are laid out within their occurrence. Intervals split at offset changes and at the repeated-range boundaries. The pieces retain the same entry identity, highlight together, open the same editor, and show the full elapsed duration. UTC endpoints remain authoritative; visual height is not a substitute for elapsed duration. Navigation advances by the active view's day or week. Switching views preserves the selected day and its display zone. Work Suggestions are available in day view.
