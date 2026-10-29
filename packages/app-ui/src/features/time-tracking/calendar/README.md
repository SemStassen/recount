# Calendar

Calendar composition, draft and gesture lifetimes, interval geometry, and Work Suggestions scope. Instant and wall-clock rules: [time zones](../../../../../../docs/guides/time-zones.md). [TimeTrackingPage](../time-tracking-page.tsx) renders `<CalendarTimeline />` and the navigation.

Compositions and cards are at the root of this folder. Pure projection and geometry are in `layout/`. The gesture pipeline and drag primitives are in `interaction/`. Suggestions are in `../work-suggestions/`.

## State and editor lifetime

[calendarSelectionAtom](./calendar-state.ts) holds `focusedDay`. The day count (1 to 7, default 1) is a device setting in [recount.settings](../../../atoms/settings.ts). Day view and Week view in the view menu set the day count to 1 and 7. A change of the day count keeps the focused day and zone. Seven days show the week of the focused day, from the user's `weekStartsOn` preference. Fewer days start at the focused day. Navigation moves by the day count. The visible days come from the focused day and the day count. `calendarScaleAtom(day)` shares the projection of each day. The clock is not a scale dependency.

When the editor opens, it captures a day. Later navigation does not change that day.

- New time entry uses the focused day and [fills the gap after its last entry](../time-entry-editor/new-time-entry-interval.ts). Today, it ends at the next 15-minute step after now. On other days, it lasts one hour. An empty day starts one hour before now or at 09:00.
- Edit and review use the original start date of the interval in the calendar zone. If the user selects a continuation on a different date, the original day stays.

Update and review forms are keyed by entry or suggestion ID. Thus a different item resets the form, and the same item does not.

## Composition

[calendar-lanes.ts](./layout/calendar-lanes.ts) supplies one ordered lane description for header, body, and track construction. Several days have one recorded lane per day. A single day may add a suggestion lane for the same date on supported hosts. The time axis belongs to the grid, not a `CalendarLane`. Each content lane has a clock-change overlay and now indicator.

The timeline owns the grid tracks. Header and content rows inherit them through CSS subgrid, so headers share height even when controls wrap. Suggestions use a maximum of 360px or half the content width, whichever is smaller. Recorded entries fill the remaining width, or the full width on hosts without suggestions.

## Pointer interactions

[The page-local editor](../time-entry-editor/use-time-entry-editor.ts) owns one TanStack form for all editable values and an immutable opening baseline. Callers open, move and close drafts with intervals and new-draft values. Only the fields of the panel edit the form. [useTimeEntryWrites](../time-entry-editor/use-time-entry-writes.ts) owns the create, update and delete calls. The editor makes the one writer of the page, and the Work Suggestion review writes through it. The writer runs one write at a time, because two pushes in flight can reach the server out of order. The calendar subscribes to the draft through [useTimeEntryPreview](../time-entry-editor/use-time-entry-preview.ts), so a drag re-renders the calendar and not the page.

- New time entry, empty-space selection and Work Suggestion review start the same creation draft and preview.
- A click on a Time Entry, or a drag released on a different entry or empty space, replaces an unsaved draft without confirmation.
- A click on the background of the time grid closes the panel and discards the draft.
- The calendar preview shows the editable times and the Project assignment. It replaces the selected saved card in the collision layout.

Drag empty space to select an interval. Drag the middle of a card to move it. Drag an invisible full-width endpoint area to resize.

- Mouse uses a 5px threshold and 15-minute steps. Touch and pen keep scrolling (`touch-action: pan-y`) and the click-to-edit flow.
- A drag of the open draft updates its times continuously. All other gestures show a temporary preview next to the draft, and open the editor only after release. Thus the gesture does not move the week-column geometry, and a cancelled gesture changes nothing.
- Gestures do not start while a save or delete is in progress.
- Resize and create keep at least one 15-minute step.
- All changes stay local until an explicit form submit. A drag release never saves.
- A successful create or update closes the panel. A failure keeps the draft.
- Query refreshes do not rebase an open draft. Updates submit only the differences from the opening baseline. We accept some staleness.

[startCalendarGesture](./interaction/calendar-gesture.ts) owns the policy of one gesture: proposals, its temporary preview, and what release or cancel does to the draft. [useCalendarInteraction](./interaction/use-calendar-interaction.ts) binds it to React lifetimes and merges the draft and gesture previews for the lanes.

- Escape, pointer cancel, focus loss, an invalid horizontal drop and calendar navigation cancel the gesture. Past the top or bottom edge of the scroller, hits clamp to the visible edge, so autoscroll continues.
- A move or resize of the open draft captures its times from before the drag. A cancel restores them, so earlier unsaved edits stay.
- Calendar day navigation and a change of the day count keep the draft open with its captured zone. When the user leaves Time Tracking or changes the Workspace, the editor unmounts and discards the draft.
- Previews never write query atoms. There is no gesture mutation path and no acknowledgment overlay. The `isWriting` flag of the editor is the only write gate. It is on while a write of the editor or of the review is in flight.

[Interval proposals](./interaction/calendar-interval-proposal.ts) keep the elapsed duration and the timestamp precision during a move, also when the user grabs a continuation. A resize keeps the opposite original endpoint fixed. When the dragged endpoint crosses it, the endpoints are sorted, so the interval can flip in either direction across dates. Only pieces with real endpoints get resize handles. Day clipping and visual minimums do not make timestamps. Create and resize can span visible recorded days. The inverse projection of the scale resolves repeated-hour occurrences and rejects skipped wall times.

[calendar-dom.ts](./interaction/calendar-dom.ts) owns the `data-calendar-*` attributes. With them, one delegated pointer handler finds the pressed entry, the day column under the pointer, and the scroller. No other code writes those names.

[Pointer drags](./interaction/drag/pointer-drag.ts) own the movement threshold, capture and native cancel lifetime. [Autoscroll](./interaction/drag/autoscroll.ts) owns frame scheduling and bounded edge scrolling. Calendar hit testing decides where scroll and drop are permitted. These primitives contain no Time Entry policy.

- The DOM adapter measures lane positions again during autoscroll.
- The pointer drag module tracks window-level movement and release independently of element capture. Thus a lost capture does not stop a drag.
- A quick release can complete, even when the browser coalesced the intermediate moves.

## Suggestions scope

The host stores suggestions for each Workspace by instant. It returns a day as a range over them (see [Work Suggestions](../../../../../../apps/desktop/src/main/work-suggestions/README.md)). The interface holds no list of suggestions.

- [useWorkSuggestionDay](../work-suggestions/use-work-suggestions.ts) reads the focused day through one atom for each host and day.
- One generation atom tracks the single active run. A run for a different day shows only as busy.
- A run continues when the user navigates away, and stores its result when it finishes. After a background run, the host tells the lane to read the day again.
- [useWorkSuggestionReview](../work-suggestions/use-work-suggestion-review.ts) writes the Time Entries first. It records each decision on the host only after the server confirms. Then it refreshes the day.
- The lane shows only pending suggestions. Accepted suggestions show as Time Entries.
- A click on a suggestion opens it as a draft. Save accepts it. The panel menu dismisses it.

## Time-scale vocabulary

| Term | Meaning |
| --- | --- |
| **Interval** | Original UTC start/stop pair |
| **Wall time** | A local clock reading, not a UTC instant |
| **Wall-time band** (`CalendarWallTimeBand`) | Half-open local-minute range, split where the set of occurrences changes. Not always hourly. |
| **Occurrence** (`CalendarWallTimeOccurrence`) | Actual UTC interval/offset for a band: none if skipped, one normally, two if repeated |
| **Offset transition** | Exact instant of an offset change. DST is one cause. |
| **Clock-change band** (`CalendarClockChangeBand`) | View-specific overlay geometry, distinct from the bands used for layout |
| **Layout piece** (`CalendarIntervalLayoutPiece`) | One projected part of an interval. `layoutPieces` belongs to one entry. `layoutPiecesByEntryId` is the layout map. |
| **Rectangle / surface / path** | Percentage geometry / joined card shape / serialized SVG shape |

At the Amsterdam spring change, 02:00–03:00 has no occurrences. At the autumn change, it has two, with UTC+02:00 and UTC+01:00 offsets. An ordinary day can be one 00:00–24:00 band. [getCalendarWallTimeBands](./layout/calendar-time-scale.ts) uses [getOffsetTransitions](../../../lib/utils/date-time.ts). Developer presets use the same transition facts. They do not interpret rendered geometry.

Name functions by operation/result, predicates with `is`/`has`, and numeric coordinates by unit (`topPercent`, `heightPixels`). Use `layoutPieces` rather than ambiguous `segments`. Style names identify anatomy/concept, with meaningful modifiers such as `titleCompact`.

## Projection and card geometry

[makeCalendarScale(day, dayCount)](./layout/calendar-time-scale.ts) computes the bands once. It owns ticks, overlays, instant positions, visibility and interval layout. All geometry uses numeric percentages. Render styles add CSS units. The day of each lane stays explicit.

- A single day uses a chronological 23/24/25-hour elapsed axis, omits skipped clock ranges, and stacks repeated occurrences vertically. Entries crossing a transition remain continuous. The same projection serves suggestions.
- Several days keep shared 24-hour wall-clock rows with a 64px minimum hour height. Skipped ranges are shaded. Repeated occurrences get separate horizontal lanes with offset labels, even when one has no entries. Overlaps are calculated within each occurrence.
- [Interval layout](./layout/calendar-interval-layout.ts) clips to the displayed day and occurrences, and returns pieces in time order. Visibility is decided before visual minimums. A visual minimum of 20 elapsed minutes applies before the split and collision calculation. Pieces can be smaller, and day bounds still clip them. Actual timestamps and duration do not change. Cards have no separate CSS minimum height that could cover a gap.
- Entries and suggestions calculate collisions independently. [CalendarEntry](./calendar-entry.tsx) renders one native button, joined surface and keyboard target for each interval. It has recorded or suggested styles, Project labels, focus behavior and a shared right margin. Suggestions add a dashed border and a review accessible name. Labels describe the full original interval one time.
- [makeCalendarEntrySurface](./layout/calendar-entry-surface.ts) joins pieces into a stepped outline and keeps skipped-hour and collision gaps. Labels use the largest piece. Rectangular cards use CSS. Only non-rectangular surfaces need SVG and measurement for pixel-sized rounding and spacing.

All pieces keep one entry identity. They highlight together and open the same editor. UTC endpoints own the elapsed duration. Visual height does not measure it. Query, privacy and editor intent stay with the owners of the recorded and suggestion lanes.
