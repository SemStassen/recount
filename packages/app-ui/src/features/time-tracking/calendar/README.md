# Time Tracking calendar

Use this reference for calendar composition, selection/editor lifetimes, interval geometry, and Work Suggestions scope. [Time-zone guidance](../../../../../../docs/guides/time-zones.md) owns instant and wall-clock conversion rules. The Workspace home route renders [TimeTrackingPage](../time-tracking-page.tsx), which renders `<CalendarTimeline />` and places navigation independently.

## State and editor lifetime

[calendarSelectionAtom](./calendar-state.ts) holds `focusedDay` and `view`. Day is the default; switching view retains the focused day and zone. Week view runs Monday–Sunday; navigation advances one calendar day or seven days. Visible days derive from the selection. `calendarScaleAtom(day)` shares each day's projection; the clock is not a scale dependency.

Opening the editor captures a day independently of subsequent navigation: New time entry uses the focused day; editing/review uses the interval's original start date in the calendar zone. Selecting a continuation on another date keeps that original day. Selecting another entry or suggestion opens a new draft identity; selecting the same Time Entry preserves its unsaved values.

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

[The page-local editor actor](../time-entry-editor/time-entry-editor-machine.ts) owns editable values, the immutable opening entry, validation, and interaction transitions. Parallel draft and gesture regions separate `closed/editing/saving/deleting` from `idle/tracking.pressed/tracking.dragging`. A gesture holds a temporary proposal while the draft stays unchanged. React renders controlled pickers and the calendar preview from a derived view; it does not inspect machine states. Releasing a valid drag commits the proposal to the draft; cancellation simply discards it. [The React hook](../time-entry-editor/use-time-entry-editor.ts) uses the official `@xstate/react` `useActor` hook. React owns startup, subscription, error propagation, and unmount cleanup; there is no page-owned Effect actor runtime. Writes bridge to Effect with the async actor's `AbortSignal`, so stopping a worker interrupts its RPC task and releases its scoped resources. New time entry, empty-space selection, and Work Suggestion review seed the same creation draft and preview. Clicking or dragging another Time Entry replaces an unsaved draft without confirmation. The calendar preview reflects editable times and Project assignment, replacing the selected saved card in the collision layout.

Drag empty space to select an interval, the card middle to move, or an invisible full-width endpoint area to resize. Mouse and pen use a 5px threshold and 15-minute steps; touch retains scrolling and the editor flow. If the panel is open, its times update continuously during a drag. A closed panel opens only after release so the gesture does not shift week-column geometry. Every change remains local until explicit form submission; releasing a drag never saves. Saving or deleting freezes that draft until completion; opening another entry or creation draft is still allowed. Each write captures an immutable submission in its own [feature-scoped async worker](../time-entry-editor/time-entry-write-worker.ts) through [editor operations](../time-entry-editor/time-entry-editor-operations.ts). Queries stay on existing atoms; the same atom runtime constructs the stateless operations service. Writes borrow the atom runtime's RPC client and Reactivity service and use the existing Workspace RPCs and invalidation keys. The installed `AtomRpc.mutation` shares one interruptible mutation atom per RPC tag, so independent writes call that client directly rather than sharing mutable mutation state. Replacing or closing a draft detaches its submission without cancelling the worker; only the matching request can change the visible editor. Successful creation, update, or deletion closes only its matching draft; late results cannot close a newer editor. Failure retains the matching draft and reports the error. Query refreshes do not rebase an open draft. Updates submit only differences from the opening baseline; some staleness is deliberately accepted.

[useCalendarInteraction](./use-calendar-interaction.ts) adapts DOM measurements and pointer presses into actor input. [Pointer sessions](./calendar-pointer-session.ts) acquire listeners inside the invoked callback actor, synchronously before the press handler returns. Quick releases therefore need no asynchronous event queue. The machine owns pressed/dragging states and the temporary proposal while the panel is closed; invoked callback actors return cleanup functions for pointer tracking and autoscroll. Stopping the gesture releases both resources. Escape, pointer cancellation, focus loss, an invalid drop, or calendar navigation cancels the gesture. A move or resize computes a proposal from the original interval without changing the underlying draft until release, so cancellation preserves earlier unsaved edits without rollback. Unexpected pointer-session completion also discards the proposal and returns the gesture region to idle. Calendar day/view navigation keeps the draft open with its captured zone; leaving Time Tracking or switching Workspace unmounts the editor and discards it. Previews never write query atoms. There is no gesture mutation path, acknowledgment overlay, or shared pending-write gate.

[Interval proposals](./calendar-interaction.ts) preserve elapsed duration and timestamp precision when moving, including when a continuation is grabbed. Resizing keeps the opposite original endpoint fixed and sorts the endpoints when the dragged one crosses it, allowing flipping in either direction across dates. Only pieces containing genuine endpoints receive resize handles; day clipping and visual minimums do not manufacture timestamps. Creation and resizing can span visible recorded days; the scale's inverse projection resolves repeated-hour occurrences and rejects skipped wall times.

[Pointer drags](./drag/pointer-drag.ts) own the movement threshold, capture, and native cancellation lifetime. [Autoscroll](./drag/autoscroll.ts) owns frame scheduling and bounded edge scrolling; calendar hit testing decides where scrolling and dropping are allowed. These primitives contain no Time Entry policy. The DOM adapter re-measures lane positions while autoscrolling. The pointer drag module tracks window-level movement and release independently of element capture, so losing capture does not abort a drag. Quick releases can complete even when intermediate moves were coalesced away.

## Suggestions scope

Controls use [useWorkSuggestionActions](../work-suggestions/use-work-suggestions.ts); the lane reads generated suggestions and the Project catalog. One in-memory atom holds suggestions and active run ID. Entry selection opens an update draft; suggestion selection seeds ordinary creation in the same form. Approving a suggestion creates a Time Entry and leaves the suggestion displayed.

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

[Pointer-drag tests](./drag/pointer-drag.test.ts) cover capture-loss recovery, quick and missed releases, unrelated pointers, cancellation, and cleanup. [Actor-owned interaction tests](../../../../tests/calendar/interaction-state.test.tsx) exercise the actual editor and pointer hooks with the real XState actor and cancellation-aware Effect RPC bridge: explicit submission, continuous updates, pre-drag restoration, stable drafts, replacement, quick-release buffering, write races, save/delete failure, and scope cleanup under React Strict Mode. Their styled controls and transport are substituted; they do not establish browser usability. [Autoscroll tests](./drag/autoscroll.test.ts) cover bounded scrolling and explicit cleanup. [Interaction tests](../../../../tests/calendar/interaction.test.ts) cover inverse projection, interval proposals, and genuine endpoint handles. [Clock-change layout tests](../../../../tests/calendar/clock-change-layout.test.ts) cover projection, visual minimums, day clipping, transition offsets, and shared scale behavior. [Lane tests](../../../../tests/calendar/lanes.test.ts) cover suggestion/day alignment; [surface tests](./calendar-entry-surface.test.ts) cover joined outlines. [Developer presets](../../../../tests/developer-tools/clock-presets.test.ts) consume the same transition discovery. Run `vp run @recount/app-ui#test` for the existing suite.
