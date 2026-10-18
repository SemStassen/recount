# Time Tracking calendar

Use this reference for calendar composition, selection/editor lifetimes, interval geometry, and Work Suggestions scope. [Time-zone guidance](../../../../../../docs/guides/time-zones.md) owns instant and wall-clock conversion rules. The Workspace home route renders [TimeTrackingPage](../time-tracking-page.tsx), which renders `<CalendarTimeline />` and places navigation independently.

## State and editor lifetime

[calendarSelectionAtom](./calendar-state.ts) holds `focusedDay` and `view`. Day is the default; switching view retains the focused day and zone. Week view runs Monday–Sunday; navigation advances one calendar day or seven days. Visible days derive from the selection. `calendarScaleAtom(day)` shares each day's projection; the clock is not a scale dependency.

Opening the editor captures a day independently of subsequent navigation: New time entry uses the focused day; editing/review uses the interval's original start date in the calendar zone. Selecting a continuation on another date keeps that original day. Update/review forms are keyed by entry/suggestion ID, so selecting a different item resets the form while selecting the same item does not.

## Composition

| Part | Responsibility |
| --- | --- |
| [CalendarTimeline](./calendar-timeline.tsx) | Complete timeline, selection/host reads, ordered lanes, headers, bodies, grid tracks |
| [CalendarHeaderRow](./calendar-header-row.tsx) / [CalendarHeaderCell](./calendar-header-cell.tsx) | Sticky shared header row, column subgrid, day/control cells, time-axis spacer |
| [CalendarTimeGrid](./calendar-time-grid.tsx) | One vertical scroller, shared time axis and column subgrid |
| [CalendarLane](./calendar-lane.tsx) | One day's grid lines and clock-change overlay |
| [CalendarDayHeader](./calendar-day-header.tsx) | Zoned date heading and today emphasis |
| [CalendarTimeEntriesLane](./calendar-time-entries-lane.tsx) | Completed entries, gesture previews, endpoint handles, editor selection |
| [CalendarNowIndicator](./calendar-now-indicator.tsx) | Current-time line or axis label for today |
| [CalendarClockChangeOverlay](./calendar-clock-change-overlay.tsx) | Shading and labels for skipped/repeated clock ranges |
| [CalendarNavigation](./calendar-navigation.tsx) | Previous, next, and today actions, placed outside the timeline |
| [WorkSuggestionsControls](../work-suggestions/work-suggestions-controls.tsx) / [WorkSuggestionsLane](../work-suggestions/work-suggestions-lane.tsx) | Generation/cancellation and separate suggestion cards/review |

[calendar-lanes.ts](./calendar-lanes.ts) supplies one ordered lane description for header, body, and track construction. Week view has one recorded lane per day. Day view may add a suggestion lane for the same date on supported hosts. The time axis belongs to the grid, not a `CalendarLane`. Each content lane has a clock-change overlay and now indicator.

The timeline owns grid tracks. Header/content rows inherit them through CSS subgrid, so headers share height even when controls wrap. Suggestions occupy at most 360px or half the content width, whichever is smaller; recorded entries fill the remainder and the full width on unsupported hosts. Calendar compositions, cards, and geometry stay colocated; suggestions stay in `../work-suggestions/`. Supporting components are implementation, not a page-level lane configuration API.

## Pointer interactions

[Editor state](../time-entry-editor/time-entry-editor-state.ts) owns panel identity, editable times, acknowledgment baselines, and typed transitions. [Calendar interaction state](./calendar-interaction-state.ts) owns gesture proposals, cancellation, save handoff, and derived previews in Effect atoms. [Workspace assembly](./calendar-interaction-atoms.ts) supplies query and pending-write atoms; the same transition interface accepts in-memory atoms in tests. [useCalendarInteraction](./use-calendar-interaction.ts) only binds that state to recorded-lane DOM lifetimes. Drag empty space to open the create panel with the selected times, the card middle to move, or an invisible full-width endpoint area to resize. The selected range remains visible while its create panel is open, can itself be moved/resized while keeping the time fields in sync, follows changes to its time fields, and clears on dismissal or successful creation. Dragging empty space again replaces both dates and times in a fresh create-form session; an active submission blocks replacement. Dragging or selecting a saved entry replaces an unsaved creation with its update panel. The update panel and calendar share the editable interval: manual time changes preview locally, and dragging/resizing saves the time patch on release while keeping the panel fields synchronized. Creation saves only when the form is submitted; move/resize release submits one existing update mutation. Previews stay local and never write query atoms. Leaving the Time Tracking page or switching Workspace discards the editor and any unsaved preview. Query refreshes advance the update baseline while preserving explicitly edited times and assignments. Click still opens the editor. Mouse and pen use a 5px threshold and 15-minute steps; touch retains scrolling and the editor flow.

[Interval proposals](./calendar-interaction.ts) preserve elapsed duration and timestamp precision when moving, including when a continuation is grabbed. Resizing keeps the opposite original endpoint fixed and sorts the endpoints when the dragged one crosses it, allowing flipping in either direction across dates. Only pieces containing genuine endpoints receive resize handles; day clipping and visual minimums do not manufacture timestamps. Creation and resizing can span visible recorded days; the scale's inverse projection resolves repeated-hour occurrences and rejects skipped wall times.

[Pointer drags](./drag/pointer-drag.ts) own the movement threshold, capture, and native cancellation lifetime. [Autoscroll](./drag/autoscroll.ts) owns frame scheduling and bounded edge scrolling; calendar hit testing decides where scrolling and dropping are allowed. These primitives contain no calendar or Time Entry policy. The DOM adapter re-measures lane positions while autoscrolling. [Pointer sessions](./drag/pointer-session.ts) own native window-level movement and release independently of element capture, so losing capture does not abort a drag. Quick releases can complete even when intermediate moves were coalesced away. Escape, browser pointer cancellation, focus loss, invalid drops, navigation, or a changed source interval cancel the draft. A closed update panel opens only after release so week columns stay stable during the gesture. Writes disable competing gestures, form fields, submission, and deletion until resolved; failures refresh the authoritative query and ask the user to check before retrying. Server acknowledgments bridge the query-refresh handoff without a command queue or optimistic cache updates.

## Suggestions scope

Controls use [useWorkSuggestionActions](../work-suggestions/use-work-suggestions.ts); the lane reads generated suggestions and the Project catalog. One in-memory atom holds suggestions and active run ID. Entry/suggestion selection opens `timeEntryPanelAtom`; approving a suggestion creates an ordinary Time Entry and leaves the suggestion displayed.

Changing host, day range, or zone, switching to week view, leaving the screen, or remounting on Workspace change cancels native generation and clears results. Returning starts empty. Superseded/cancelled runs cannot publish late results. Scope changes preserve the calendar DOM/scroll position. There are no session objects, scope-keyed caches, or persisted suggestions.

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

For Amsterdam's spring change, 02:00–03:00 has no occurrences; at the autumn change it has two, with UTC+02:00 and UTC+01:00 offsets. An ordinary day can be one 00:00–24:00 band. [getCalendarWallTimeBands](./calendar-time-scale.ts) uses [getOffsetTransitions](../../../lib/utils/date-time.ts); developer presets consume the same transition facts rather than interpreting rendered geometry.

Name functions by operation/result, predicates with `is`/`has`, and numeric coordinates by unit (`topPercent`, `heightPixels`). Use `layoutPieces` rather than ambiguous `segments`. Style names identify anatomy/concept, with meaningful modifiers such as `titleCompact`.

## Projection and card geometry

[createCalendarScale(day, view)](./calendar-time-scale.ts) computes bands once and owns ticks, overlays, instant positions, visibility, and interval layout. All geometry uses numeric percentages; render styles add CSS units. Per-lane days remain explicit.

- Day view uses a chronological 23/24/25-hour elapsed axis, omits skipped clock ranges, and stacks repeated occurrences vertically. Entries crossing a transition remain continuous. The same projection serves suggestions.
- Week view keeps shared 24-hour wall-clock rows with a 64px minimum hour height. Skipped ranges are shaded; repeated occurrences reserve separate offset-labeled horizontal lanes even when one has no entries. Overlaps are calculated within each occurrence.
- [Interval layout](./calendar-interval-layout.ts) clips to the displayed day/occurrences and returns chronological pieces. Visibility is decided before visual minimums. A 20-minute elapsed visual minimum is applied before splitting/collision calculation; pieces may be smaller and day bounds still clip them. Actual timestamps/duration remain unchanged, and cards have no independent CSS minimum height that could cover a gap.
- Entries and suggestions calculate collisions independently. [CalendarEntry](./calendar-entry.tsx) renders one native button, joined surface, and keyboard target per interval, with recorded/suggested styling, Project labels, focus/disabled behavior, and a shared right margin. Suggestions add a dashed border and review accessible name. Labels describe the full original interval once.
- [createCalendarEntrySurface](./calendar-entry-surface.ts) joins pieces into a stepped outline while preserving skipped-hour/collision gaps. Labels use the largest piece. Rectangular cards use CSS; only non-rectangular surfaces require SVG and measurement for pixel-sized rounding/spacing.

All pieces retain one entry identity, highlight together, and open the same editor. UTC endpoints own elapsed duration; visual height does not measure it. Query, privacy, and editor intent remain with the recorded/suggestion lane owners.

## Verification

[Pointer-session tests](./drag/pointer-session.test.ts) cover capture-loss recovery, quick releases, cancellation, and cleanup. [Registry transition tests](../../../../tests/calendar/interaction-state.test.ts) cover panel replacement, preview edits, cross-day flipping, cancellation, sparse saves, query handoff, and late-response ownership. [Pointer-drag tests](./drag/pointer-drag.test.ts) and [autoscroll tests](./drag/autoscroll.test.ts) cover the extracted browser primitives. [Interaction tests](../../../../tests/calendar/interaction.test.ts) cover inverse projection, interval proposals, and genuine endpoint handles. [Clock-change layout tests](../../../../tests/calendar/clock-change-layout.test.ts) exercise projection, visual minimums, day clipping, transition offsets, and shared scale behavior. [Lane tests](../../../../tests/calendar/lanes.test.ts) cover suggestion/day alignment; [surface tests](./calendar-entry-surface.test.ts) cover joined outlines. [Developer presets](../../../../tests/developer-tools/clock-presets.test.ts) consume the same transition discovery. These tests do not establish browser interaction or usability. Run `vp run @recount/app-ui#test` for the existing suite.
