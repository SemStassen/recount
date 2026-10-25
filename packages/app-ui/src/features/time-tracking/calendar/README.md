# Calendar

Calendar composition, draft and gesture lifetimes, interval geometry, and Work Suggestions scope. Instant and wall-clock rules: [time zones](../../../../../../docs/guides/time-zones.md). [TimeTrackingPage](../time-tracking-page.tsx) renders `<CalendarTimeline />` and the navigation.

Compositions and cards sit at this folder's root, pure projection and geometry in `layout/`, the gesture pipeline and drag primitives in `interaction/`; suggestions live in `../work-suggestions/`.

## State and editor lifetime

[calendarSelectionAtom](./calendar-state.ts) holds `focusedDay` and `view`. Day is the default; switching view keeps the focused day and zone. Week view starts on the user's `weekStartsOn` preference; navigation moves one calendar day or seven. Visible days derive from the selection. `calendarScaleAtom(day)` shares each day's projection; the clock is not a scale dependency.

Opening the editor captures a day independently of subsequent navigation: New time entry uses the focused day and [fills the gap after its last entry](../time-entry-editor/new-time-entry-interval.ts): on today it ends at the next 15-minute step after now, on other days it lasts an hour, and an empty day starts an hour before now or at 09:00; editing/review uses the interval's original start date in the calendar zone. Selecting a continuation on another date keeps that original day. Update/review forms are keyed by entry/suggestion ID, so selecting a different item resets the form while selecting the same item does not.

## Composition

[calendar-lanes.ts](./layout/calendar-lanes.ts) supplies one ordered lane description for header, body, and track construction. Week view has one recorded lane per day. Day view may add a suggestion lane for the same date on supported hosts. The time axis belongs to the grid, not a `CalendarLane`. Each content lane has a clock-change overlay and now indicator.

The timeline owns grid tracks. Header/content rows inherit them through CSS subgrid, so headers share height even when controls wrap. Suggestions occupy at most 360px or half the content width, whichever is smaller; recorded entries fill the remainder and the full width on unsupported hosts.

## Pointer interactions

[The page-local editor](../time-entry-editor/use-time-entry-editor.ts) owns one TanStack form for all editable values and an immutable opening baseline. Callers open, move, and close drafts with intervals and new-draft values, and only the panel's fields edit the form; [useTimeEntryWrites](../time-entry-editor/use-time-entry-writes.ts) owns the create, update, and delete calls. The calendar subscribes to the draft through [useTimeEntryPreview](../time-entry-editor/use-time-entry-preview.ts), so dragging re-renders the calendar rather than the page. New time entry, empty-space selection, and Work Suggestion review seed the same creation draft and preview. Clicking a Time Entry, or releasing a drag on another entry or empty space, replaces an unsaved draft without confirmation. Clicking the time grid's background closes the panel and discards the draft. The calendar preview reflects editable times and Project assignment, replacing the selected saved card in the collision layout.

Drag empty space to select an interval, the card middle to move, or an invisible full-width endpoint area to resize. Mouse uses a 5px threshold and 15-minute steps; touch and pen retain scrolling (`touch-action: pan-y`) and the click-to-edit flow. Dragging the open draft updates its times continuously. Any other gesture shows a temporary preview beside the draft and opens the editor only after release, so the gesture does not shift week-column geometry and a cancelled gesture changes nothing. Gestures do not start while a save or delete is in flight. Resizing and creation keep at least one 15-minute step. Every change remains local until explicit form submission; releasing a drag never saves. Successful creation or update closes the panel, while failure retains the draft. Query refreshes do not rebase an open draft. Updates submit only differences from the opening baseline; some staleness is deliberately accepted.

[startCalendarGesture](./interaction/calendar-gesture.ts) owns one gesture's policy: proposals, its temporary preview, and what release or cancellation does to the draft. [useCalendarInteraction](./interaction/use-calendar-interaction.ts) binds it to React lifetimes and merges the draft and gesture previews for the lanes. Escape, pointer cancellation, focus loss, an invalid horizontal drop, or calendar navigation cancels the gesture; past the scroller's top or bottom edge, hits clamp to the visible edge so autoscroll continues. Moving or resizing the open draft captures its pre-drag times and restores them on cancellation, preserving earlier unsaved edits. Calendar day/view navigation keeps the draft open with its captured zone; leaving Time Tracking or switching Workspace unmounts the editor and discards it. Previews never write query atoms. There is no gesture mutation path or acknowledgment overlay; the editor's `isWriting` flag is the only write gate.

[Interval proposals](./interaction/calendar-interval-proposal.ts) preserve elapsed duration and timestamp precision when moving, including when a continuation is grabbed. Resizing keeps the opposite original endpoint fixed and sorts the endpoints when the dragged one crosses it, allowing flipping in either direction across dates. Only pieces containing genuine endpoints receive resize handles; day clipping and visual minimums do not manufacture timestamps. Creation and resizing can span visible recorded days; the scale's inverse projection resolves repeated-hour occurrences and rejects skipped wall times.

[calendar-dom.ts](./interaction/calendar-dom.ts) owns the `data-calendar-*` attributes that let one delegated pointer handler find the pressed entry, the day column under the pointer, and the scroller; nothing else spells those names.

[Pointer drags](./interaction/drag/pointer-drag.ts) own the movement threshold, capture, and native cancellation lifetime. [Autoscroll](./interaction/drag/autoscroll.ts) owns frame scheduling and bounded edge scrolling; calendar hit testing decides where scrolling and dropping are allowed. These primitives contain no Time Entry policy. The DOM adapter re-measures lane positions while autoscrolling. The pointer drag module tracks window-level movement and release independently of element capture, so losing capture does not abort a drag. Quick releases can complete even when intermediate moves were coalesced away.

## Suggestions scope

The host stores suggestions per Workspace by instant, and returns any day as a range over them (see the [desktop README](../../../../../../apps/desktop/README.md#work-suggestions-experimental-macos)); the interface holds no suggestion list of its own. [useWorkSuggestionDay](../work-suggestions/use-work-suggestions.ts) reads the focused day's view through a per-host, per-day atom, and one generation atom tracks the single active run, so another day's run shows only as busy. Runs continue across navigation and store their result when they finish. Showing a day whose suggestions are not final yet adds what finished since its last run, once per day shown; runs the host starts in the background nudge the lane to re-read the day. [useWorkSuggestionReview](../work-suggestions/use-work-suggestion-review.ts) writes Time Entries first and records each decision on the host only after the server confirms, then refreshes the day. The lane shows pending suggestions only; accepted ones appear as Time Entries.

Every calendar card moves focus with J/K or the arrow keys in start order across lanes. Suggestions also take Enter (accept), E (edit), S (split), M (merge with the next), and Backspace (dismiss); Time Entries take E, S, and M as single server Commands. Split proposes the middle snapped to a quarter hour, then opens the second part in the editor.

## Time-scale vocabulary

| Term | Meaning |
| --- | --- |
| **Interval** | Original UTC start/stop pair |
| **Wall time** | A local clock reading, not a UTC instant |
| **Wall-time band** (`CalendarWallTimeBand`) | Half-open local-minute range partitioned where the set of occurrences changes; not necessarily hourly |
| **Occurrence** (`CalendarWallTimeOccurrence`) | Actual UTC interval/offset for a band: none if skipped, one normally, two if repeated |
| **Offset transition** | Exact instant of an offset change; DST is one cause |
| **Clock-change band** (`CalendarClockChangeBand`) | View-specific overlay geometry, distinct from the bands used for layout |
| **Layout piece** (`CalendarIntervalLayoutPiece`) | One projected portion of an interval; `layoutPieces` belongs to one entry, `layoutPiecesByEntryId` is the layout map |
| **Rectangle / surface / path** | Percentage geometry / joined card shape / serialized SVG shape |

For Amsterdam's spring change, 02:00–03:00 has no occurrences; at the autumn change it has two, with UTC+02:00 and UTC+01:00 offsets. An ordinary day can be one 00:00–24:00 band. [getCalendarWallTimeBands](./layout/calendar-time-scale.ts) uses [getOffsetTransitions](../../../lib/utils/date-time.ts); developer presets consume the same transition facts rather than interpreting rendered geometry.

Name functions by operation/result, predicates with `is`/`has`, and numeric coordinates by unit (`topPercent`, `heightPixels`). Use `layoutPieces` rather than ambiguous `segments`. Style names identify anatomy/concept, with meaningful modifiers such as `titleCompact`.

## Projection and card geometry

[createCalendarScale(day, view)](./layout/calendar-time-scale.ts) computes bands once and owns ticks, overlays, instant positions, visibility, and interval layout. All geometry uses numeric percentages; render styles add CSS units. Per-lane days remain explicit.

- Day view uses a chronological 23/24/25-hour elapsed axis, omits skipped clock ranges, and stacks repeated occurrences vertically. Entries crossing a transition remain continuous. The same projection serves suggestions.
- Week view keeps shared 24-hour wall-clock rows with a 64px minimum hour height. Skipped ranges are shaded; repeated occurrences reserve separate offset-labeled horizontal lanes even when one has no entries. Overlaps are calculated within each occurrence.
- [Interval layout](./layout/calendar-interval-layout.ts) clips to the displayed day/occurrences and returns chronological pieces. Visibility is decided before visual minimums. A 20-minute elapsed visual minimum is applied before splitting/collision calculation; pieces may be smaller and day bounds still clip them. Actual timestamps/duration remain unchanged, and cards have no independent CSS minimum height that could cover a gap.
- Entries and suggestions calculate collisions independently. [CalendarEntry](./calendar-entry.tsx) renders one native button, joined surface, and keyboard target per interval, with recorded/suggested styling, Project labels, focus/disabled behavior, and a shared right margin. Suggestions add a dashed border and review accessible name. Labels describe the full original interval once.
- [createCalendarEntrySurface](./layout/calendar-entry-surface.ts) joins pieces into a stepped outline while preserving skipped-hour/collision gaps. Labels use the largest piece. Rectangular cards use CSS; only non-rectangular surfaces require SVG and measurement for pixel-sized rounding/spacing.

All pieces retain one entry identity, highlight together, and open the same editor. UTC endpoints own elapsed duration; visual height does not measure it. Query, privacy, and editor intent remain with the recorded/suggestion lane owners.
