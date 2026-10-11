# Calendar composition

The calendar displays Completed Time Entries beside optional Work Suggestions in day view, or a Monday-to-Sunday week of Completed Time Entries. It belongs to the Time Tracking feature, alongside `time-entry-editor/` and `work-suggestions/`. The Workspace home route renders `../time-tracking-page.tsx`. Calendar anatomy, cards, geometry, and calendar state live together here; suggestion rendering and coordination live in `../work-suggestions/`. This reference covers calendar components and their composition only.

The view menu beside New time entry updates the `view` field of `calendarSelectionAtom`. The atom combines `focusedDay` and `view`; visible days are calculated from that selection. Calendar geometry consumers share `calendarScaleAtom(day)`, which derives the day's projection from the selection's view; per-lane days remain explicit props. The default is day view; switching retains the focused day. Week navigation advances seven calendar days. Work Suggestions remain in day view.

`focusedDay` is the navigation anchor, not the date of every visible entry. Opening the editor captures its own day: New time entry uses the focused day; updates and suggestion reviews use the interval's actual start date in the calendar's zone. Clicking a continuation on another day does not change the interval's original date. Update and suggestion forms are keyed by the entry or suggestion ID, so selecting a different item resets the form without forcing a reset when the same item is selected again. Later calendar navigation does not retarget or reset the open editor.

## Calendar anatomy

| Term | Role |
| --- | --- |
| **Toolbar** | Page header containing date navigation, view selection, and New time entry. |
| **Timeline** | Complete time-grid calendar, including the header row and scrollable grid. |
| **Header row / header cell** | Date headings and suggestion controls aligned with the lanes, plus a spacer above the time axis. |
| **Time axis** | Local-time labels alongside the grid. Built into `CalendarTimeGrid`, not a separate component. |
| **Time grid** | Scrollable time axis and lanes, with time running vertically. |
| **Lane** | A vertical area for one day's recorded entries or suggestions. Week view has one recorded lane per day; day view may have two lanes for the same day. These occupy CSS grid columns, but are not always separate days. |
| **Entry / card** | One interval, joined visual surface, and keyboard target, even when projected into several pieces. |
| **Now indicator** | Current-time label on the axis or a line across a lane. |
| **Clock-change overlay** | Shading and labels for skipped or repeated local time. |

UI names describe these visible parts. The time-scale terminology below describes how local time maps to UTC; it is not additional calendar anatomy.

## Naming conventions

- **Interval** means the original UTC start/stop pair. **Occurrence** means an actual UTC interval corresponding to a wall-time band; it is not rendered geometry.
- **Layout piece** (`CalendarIntervalLayoutPiece`) means one projected portion of an entry. `layoutPieces` is one entry's collection; `layoutPiecesByEntryId` is the map returned by layout. Avoid `segment`, which obscures the distinction between clock occurrences and projected pieces.
- **Rectangle** (`CalendarRectangle`) means percentage geometry without time metadata. **Surface** means the joined card shape; **path** means its serialized SVG representation.
- Function names describe their operation and result, such as `clipEntriesToOccurrence` and `createRoundedContourPath`. Boolean predicates use `is` or `has`; numeric coordinates include their unit, such as `topPercent` and `heightPixels`.
- Style names identify anatomy or meaningful concepts, such as `title`, `suggestedContent`, and `recordedTime`. Append presentation modifiers to that concept, such as `titleCompact`; prefer meaning over mechanically reordering every name.

## Render tree

```text
CalendarNavigation                     previous / next / today; placed by caller

CalendarTimeline                       one vertical scroller, shared grid tracks
├─ CalendarHeaderRow                    one sticky row, column subgrid
│  ├─ CalendarHeaderCell                built-in time-axis spacer
│  ├─ CalendarHeaderCell
│  │  └─ CalendarDayHeader
│  └─ CalendarHeaderCell                hidden on unsupported hosts
│     └─ WorkSuggestionsControls        Generate / Cancel
└─ CalendarTimeGrid                     column subgrid
   ├─ time axis                         labels from the active time scale
   ├─ CalendarLane                      completed entries
   │  ├─ CalendarClockChangeOverlay
   │  ├─ CalendarTimeEntriesLane
   │  │  └─ CalendarEntry × visible entry (recorded variant)
   │  └─ CalendarNowIndicator            overlay on today's date
   └─ CalendarLane                      hidden on unsupported hosts
      └─ WorkSuggestionsLane
         └─ CalendarEntry × suggestion (suggested variant)
```

`CalendarTimeline` derives one ordered lane description from the selection and host's Work Suggestions support. Each lane produces its header cell, body, and grid track together. Entry and suggestion cards keep separate meanings and collision layouts while sharing the same body height and time origin. Every lane includes a clock-change overlay and now indicator.

## Composition ownership

| Entry point | Responsibility | Inputs |
| --- | --- | --- |
| [CalendarTimeline](calendar-timeline.tsx) | Complete timeline: lane order, headers, bodies, and grid tracks | No props; reads selection and host support |
| [CalendarHeaderRow](calendar-header-row.tsx) | Sticky column subgrid and built-in time-axis spacer | Header `children` |
| [CalendarTimeGrid](calendar-time-grid.tsx) | Scrollable column subgrid and built-in time axis | Lane `children`; reads selection atom |
| [CalendarHeaderCell](calendar-header-cell.tsx) | Container for a day heading, controls, or the time-axis spacer | `children` |
| [CalendarLane](calendar-lane.tsx) | Shared time-grid lines and clock-change overlay for one lane | `day`, `children` |
| [CalendarDayHeader](calendar-day-header.tsx) | Date heading, with today's date highlighted | `day` |
| [CalendarTimeEntriesLane](calendar-time-entries-lane.tsx) | Completed Time Entry lane content and cards; opens the editor on selection | `day` |
| [CalendarNowIndicator](calendar-now-indicator.tsx) | Current-time line across a lane or label on the time axis | `day`, optional `placement` (`lane` or `time-axis`) |
| [CalendarClockChangeOverlay](calendar-clock-change-overlay.tsx) | Shading and labels for affected wall-time ranges | `day` |
| [WorkSuggestionsControls](../work-suggestions/work-suggestions-controls.tsx) | Generation actions | No props |
| [WorkSuggestionsLane](../work-suggestions/work-suggestions-lane.tsx) | Suggestion cards in their own horizontal lane; opens review on selection | No props |
| [CalendarNavigation](calendar-navigation.tsx) | Moves by one day or one week in the selected display zone | No props; reads/writes atoms |

`CalendarTimeline` owns `CalendarHeaderRow` and `CalendarTimeGrid`; those rows add the time-axis spacer and labels respectively. The remaining calendar anatomy in the table is supporting implementation, not a lane-configuration interface for the page. `CalendarNavigation` is placed independently, outside the timeline. Entries subscribe to their own query atoms. The timeline shows the suggestions header and lane only in day view on supported hosts. Entry and suggestion lanes open the route's editor directly through `timeEntryPanelAtom`. Approving a suggestion creates a Time Entry but does not remove the suggestion from the displayed result.

Controls use [useWorkSuggestionActions()](../work-suggestions/use-work-suggestions.ts) for catalog-backed generation, cancellation, and cleanup; the lane reads the generated list and Project catalog directly. Both access one in-memory atom containing the suggestions and active run ID. There are no session objects, scope-keyed caches, or persistence. Changing host, day range, or zone, switching to week view, or leaving the screen cancels native generation and clears the list. Changing Workspace remounts the Workspace layout and runs the same cleanup. Returning starts empty. Cancelled or superseded runs cannot publish late results. Scope changes preserve the calendar's DOM and scroll position.

`CalendarTimeline` owns the CSS grid tracks, including the built-in time axis. It caps suggestions at 360px or half the available content width, whichever is smaller; entries fill the remaining space.

## Page interface

Calendar composition parts live at this directory's top level, beside their supporting implementation. Suggestion compositions live under `../work-suggestions/`. Each exported component has its own file and styles, with direct imports; there is no public/private directory split.

```tsx
<CalendarTimeline />
```

## Supporting implementation

Cards and geometry helpers live beside the calendar compositions. They support those compositions rather than being parts the route composes directly.

- [CalendarEntry](calendar-entry.tsx) owns the native button, interval position, disabled/focus styling, Project labels, and recorded/suggested variants. Its `layoutPieces` prop accepts projected portions of an interval and renders one card and keyboard target per entry. Placement is clipped to the displayed day; labels use the original full interval. Both variants share a right margin; the suggested variant adds a dashed border and review accessible name.
- [createCalendarEntrySurface](calendar-entry-surface.ts) unions projected pieces into one outlined surface, with stepped edges where occurrence or overlap lanes narrow it. Skipped-hour and collision gaps remain open; labels appear once in the largest piece of a stepped surface. Rectangular entries use ordinary CSS cards without SVG or resize observation; only non-rectangular surfaces need measurement to preserve pixel-sized rounding and spacing. Both share entry content, actions, and visual tokens. Recorded and suggestion lanes retain their queries, editor intent, and privacy scope.

The header's time-axis spacer uses `CalendarHeaderCell`. The grid's time axis does not use `CalendarLane`: it needs labels rather than an interval background.

## Time-scale terminology

**Wall time** is the reading on a local clock, such as 02:30, rather than an exact UTC instant. **Band** is a calendar layout term used here, not a standard time-zone term.

| Term | Meaning in this calendar |
| --- | --- |
| **Wall-time band** (`CalendarWallTimeBand`) | A half-open range of local clock readings, from `startMinute` up to but not including `endMinute`, measured from local 00:00. The day is partitioned into bands wherever the set of occurrences changes. Bands are not necessarily one hour long. |
| **Occurrence** (`CalendarWallTimeOccurrence`) | One actual UTC interval corresponding to a band, with its UTC offset. An ordinary band has one occurrence; a skipped band has none; a repeated band has two. |
| **Offset transition** | The exact instant when a time zone's UTC offset changes. DST is one cause, but not the only one. A transition is an instant, not a band. |
| **Clock-change band** (`CalendarClockChangeBand`) | View-specific percentage geometry for shading or labeling an affected range. Returned as `scale.clockChangeBands`; distinct from the wall-time bands used to calculate the layout. |

For example, in `Europe/Amsterdam`, a spring transition skips 02:00–03:00: that wall-time band has no occurrences. At the autumn transition, 02:00–03:00 has two occurrences, one at UTC+02:00 and one at UTC+01:00. On an ordinary day, the whole 00:00–24:00 range can be one band with one occurrence.

`getCalendarWallTimeBands(day)` returns these local ranges and their UTC occurrences, not rendered rectangles. It uses [getOffsetTransitions](../../../lib/utils/date-time.ts) for time-zone facts, shared with the developer clock presets. The scale projects them differently for day and week views: day view omits skipped ranges and stacks repeated occurrences; week view preserves shared wall-clock rows.

## Shared layout

- [calendar-time-scale.ts](calendar-time-scale.ts) exposes `createCalendarScale(day, view)`: one projection for ticks, clock-change backgrounds, instant positions, and interval layout. It computes wall-time bands once per scale. `calendarScaleAtom(day)` shares that projection across consumers; the clock is not a scale dependency. Day scales are chronological; week scales use shared 24-hour rows with a 64px minimum hour height.
- Layout gives short entries a minimum visual duration of 20 elapsed minutes before splitting and collision calculation. Recorded and suggested entries share this rule; labels, editing, and saving retain their real timestamps. Split pieces can be smaller, and day bounds clip the visual interval. Cards have no independent CSS minimum height, so they do not paint into skipped-time ranges.
- The scale owns displayed-day visibility before applying visual minimums; recorded and suggestion lanes render only entries with projected layouts.
- [calendar-lanes.ts](calendar-lanes.ts) describes the ordered recorded-day and optional suggestion lanes. The timeline derives all grid tracks and row content from this list, rather than from separate view-specific layouts.
- [calendar-interval-layout.ts](calendar-interval-layout.ts) clips intervals to each clock occurrence and returns chronological pieces with numeric percentage positions and overlap lanes. All scale geometry uses the same numeric percentage convention; render styles alone add CSS units. Repeated-hour lanes are reserved even if only one occurrence has entries; overlaps are laid out within each occurrence. Entries and suggestions compute their collisions independently within their own positioned containers.
- Header and content rows inherit the timeline's column tracks through CSS subgrid; bodies stretch to the same height. When suggestions are unsupported, entries fill the available width. Controls live in the suggestions header; the shared header row keeps both bodies aligned even if the controls wrap.
- All labels and positions use the supplied day's zone. Day view uses 23, 24, or 25 elapsed hours and continuous entry blocks. Week view keeps 24 wall-clock rows across seven days. Day view stacks repeated occurrences vertically and omits skipped clock ranges. Week bodies shade skipped clock ranges and divide repeated ranges into offset-labeled lanes. Projected pieces join into one card surface without internal borders; the card shows the full elapsed duration once and opens the same entry or suggestion from any occupied piece. See [time-zone guidance](../../../../../../docs/time-zones.md).
- Headers share one `auto` grid row, so expanding suggestions information changes the shared header height.
