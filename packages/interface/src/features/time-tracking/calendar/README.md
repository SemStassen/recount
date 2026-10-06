# Calendar composition

The calendar displays Completed Time Entries beside optional Work Suggestions on one shared wall-clock timeline. It belongs to the Time Tracking feature, alongside `time-entry-editor/` and `work-suggestions/`. The Workspace home route renders `../time-tracking-page.tsx`. Calendar anatomy, cards, geometry, and calendar state live together here; suggestion rendering and coordination live in `../work-suggestions/`. This reference covers calendar components and their composition only.

## Render tree

```text
CalendarNavigation                     previous / next / today; placed by caller

CalendarTimeline                       one vertical scroller, shared grid tracks
├─ CalendarHeader                       one sticky row, column subgrid
│  ├─ CalendarColumnHeader              built-in hour-rail spacer
│  ├─ CalendarColumnHeader
│  │  └─ CalendarDayHeader
│  └─ CalendarColumnHeader              hidden on unsupported hosts
│     └─ WorkSuggestionsControls        Generate / Cancel
└─ CalendarContent                      column subgrid
   ├─ hour rail                         built-in labels, 1 am–11 pm
   ├─ CalendarColumnBody                completed entries
   │  ├─ CalendarTimeEntries
   │  │  └─ CalendarEntryCard × visible entry (recorded variant)
   │  └─ CalendarNowIndicator            overlay on today's date
   └─ CalendarColumnBody                hidden on unsupported hosts
      └─ WorkSuggestionsLane
         └─ CalendarEntryCard × suggestion (suggested variant)
```

The caller composes headers and bodies in matching column order within two shared rows. Entry and suggestion cards keep separate meanings and collision layouts while sharing the same body height and time origin.

## Public compositions

| Entry point | Responsibility | Inputs |
| --- | --- | --- |
| [CalendarTimeline](calendar-timeline.tsx) | Shared scroll area and grid geometry | `columns`, row `children` |
| [CalendarHeader](calendar-header.tsx) | Sticky column subgrid and built-in hour-rail spacer | Header `children` |
| [CalendarContent](calendar-content.tsx) | Body column subgrid and built-in hour rail | Body `children` |
| [CalendarColumnHeader](calendar-column-header.tsx) | Container for the day heading and controls, with column separator | `children` |
| [CalendarColumnBody](calendar-column-body.tsx) | Shared hour lines and horizontal lane layout | `children` |
| [CalendarDayHeader](calendar-day-header.tsx) | Date heading, with today's date highlighted | `day` |
| [CalendarTimeEntries](calendar-time-entries.tsx) | Completed Time Entry lane and cards; opens the editor on selection | `day` |
| [CalendarNowIndicator](calendar-now-indicator.tsx) | Current-time overlay spanning the body | `day` |
| [WorkSuggestionsControls](../work-suggestions/work-suggestions-controls.tsx) | Generation actions | No props |
| [WorkSuggestionsLane](../work-suggestions/work-suggestions-lane.tsx) | Suggestion cards in their own horizontal lane; opens review on selection | No props |
| [CalendarNavigation](calendar-navigation.tsx) | Changes the selected day in its display zone | No props; reads/writes atoms |

`CalendarTimeline` receives `CalendarHeader` and `CalendarContent` as children; those rows add the hour-rail spacer and labels respectively. `CalendarNavigation` is placed independently, outside the timeline. Entries subscribe to their own query atoms. The caller checks the platform capability and omits both the suggestions header and body on unsupported hosts. Controls and the suggestion lane each call `useWorkSuggestions()`, sharing the current run and result in an atom keyed by host and the selected calendar day's range. The hook calls generation and cancellation directly; leaving the day does not cancel native work. Workspace changes do not select different state, so suggestions may retain classifications from the previously supplied catalog. Entry and suggestion lanes open the route's editor directly through `timeEntryPanelAtom`. Approving a suggestion creates a Time Entry but does not remove the suggestion from the displayed result.

`columns` defines the CSS grid tracks for **content columns**, excluding the built-in hour rail. The route caps suggestions at 360px or half the available content width, whichever is smaller; entries fill the remaining space.

## Composing a day

Calendar composition parts live at this directory's top level, beside their supporting implementation. Suggestion compositions live under `../work-suggestions/`. Each exported component has its own file and styles, with direct imports; there is no public/private directory split.

```tsx
<CalendarTimeline
  columns={
    hasWorkSuggestions
      ? "minmax(0, 1fr) minmax(0, min(360px, calc((100% - 72px) / 2)))"
      : "minmax(0, 1fr)"
  }
>
  <CalendarHeader>
    <CalendarColumnHeader>
      <CalendarDayHeader day={day} />
    </CalendarColumnHeader>
    {hasWorkSuggestions && (
      <CalendarColumnHeader>
        <WorkSuggestionsControls />
      </CalendarColumnHeader>
    )}
  </CalendarHeader>
  <CalendarContent>
    <CalendarColumnBody>
      <CalendarTimeEntries day={day} />
      <CalendarNowIndicator day={day} />
    </CalendarColumnBody>
    {hasWorkSuggestions && (
      <CalendarColumnBody>
        <WorkSuggestionsLane />
      </CalendarColumnBody>
    )}
  </CalendarContent>
</CalendarTimeline>
```

## Supporting implementation

Cards and geometry helpers live beside the calendar compositions. They support those compositions rather than being parts the route composes directly.

- [CalendarEntryCard](calendar-entry-card.tsx) owns the native button, interval position, disabled/focus styling, Project labels, and recorded/suggested variants. Placement is clipped to the displayed day; labels use the original full interval. Both variants share a right margin; the suggested variant adds a dashed border and review accessible name.

The header's hour-rail spacer uses `CalendarColumnHeader`. The content's hour rail does not use `CalendarColumnBody`: it needs labels rather than an interval background.

## Shared layout

- [calendar-time-scale.ts](calendar-time-scale.ts) defines the fixed 24-hour visual scale, 64px minimum hour height, day bounds, and display-zone minute extraction.
- [visible-day-entries.ts](visible-day-entries.ts) selects entries intersecting the displayed day.
- [calendar-interval-layout.ts](calendar-interval-layout.ts) clips intervals to the day and computes percentage positions and overlap lanes. Entries and suggestions compute their collisions independently within their own positioned containers.
- Header and content rows inherit the timeline's column tracks through CSS subgrid; bodies stretch to the same height. When suggestions are unsupported, entries fill the available width. Controls live in the suggestions header; the shared header row keeps both bodies aligned even if the controls wrap.
- All labels and positions use the supplied day's zone. DST can make the day 23 or 25 elapsed hours, while the visual grid remains 24 wall-clock hours. See [time-zone guidance](../../../../../../docs/time-zones.md).
- Headers share one `auto` grid row, so expanding suggestions information changes the shared header height.
