# Calendar time-grid reference audit

Investigated 2026-09-24. Scope: open-source calendar implementations and primary documentation relevant to a polished day view with vertical time scrolling, which can later compose into multiple horizontal day columns. This is a source-and-documentation audit, not a visual inspection. Recommendations below are Recount-oriented inferences from the cited behavior.

## Best references

### FullCalendar TimeGrid — strongest behavioral reference

[FullCalendar's TimeGrid documentation](https://fullcalendar.io/docs) describes a shared time axis with one or more day lanes; its current [TimeGrid API](https://fullcalendar.io/docs/slotDuration) exposes slot size, start/end bounds, initial scroll position, now indicator, event rendering, and overlap behavior as separate concerns. This maps cleanly to a reusable day lane: a day is one date column, and a multi-day view composes multiple lanes against the same vertical time coordinate.

- [Initial scroll position](https://fullcalendar.io/docs/scrollTime) is distinct from the allowed time range: `scrollTime` chooses where the viewport opens, but users may scroll earlier; `slotMinTime`/`slotMaxTime` bound what exists. The default scroll is 6 a.m. and it reapplies on date-range changes unless `scrollTimeReset` is disabled. This is a useful distinction for Recount: open near a useful time without hiding early/late tracked time.
- [Slot size](https://fullcalendar.io/docs/slotDuration) is a display interval (default 30 minutes), not the underlying event duration. Keep time geometry independent from record start/end precision; labels can be less frequent than grid subdivisions.
- [Now indicator](https://fullcalendar.io/docs/nowIndicator) updates while the calendar is being viewed. Treat it as live presentation state rather than a static marker computed only on mount.
- [Overlap behavior](https://fullcalendar.io/docs/slotEventOverlap) is an explicit policy: overlapping event blocks may obscure one another or be laid out without overlap. This is a product choice and should be tuned for readability of recorded entries.
- [Event presentation hooks](https://fullcalendar.io/docs/event-display) distinguish time text, contrast color, ordering, and per-event customization. The takeaway is to keep event geometry and event content styling independently tunable.
- [Day minimum width](https://fullcalendar.io/docs/dayMinWidth) provides a horizontal scrollbar when day columns can no longer meet a minimum width (this specific FullCalendar option requires its premium ScrollGrid plugin). The general pattern is valuable even without copying the plugin: preserve a readable day width and scroll horizontally instead of crushing seven columns.

FullCalendar's [date navigation API](https://fullcalendar.io/docs/date-navigation) also separates current date, previous/next increments, `today`, and arbitrary `gotoDate`. A good calendar should have both direct navigation and scrolling; scroll alone is a poor way to recover orientation.

### React Big Calendar — useful source-level reference

[React Big Calendar](https://github.com/bigcalendar/react-big-calendar) is an established MIT-licensed, gcal/Outlook-style React calendar. Its [`TimeGrid`](https://github.com/bigcalendar/react-big-calendar/blob/master/src/TimeGrid.js) source is useful for studying decomposition: time gutter, date headers, day columns, event layers, and scroll container are separate pieces. Its [changelog](https://github.com/bigcalendar/react-big-calendar/blob/master/CHANGELOG.md) records fixes for DST-day positioning, auto-scroll while dragging at the vertical edge, and overlap layout. Those fixes are reminders that calendar quality lives in geometry and scroll edge cases as much as visual styling.

The project requires an explicit date localizer and offers date-fns, Day.js, Moment, and Globalize adapters in its [README](https://github.com/bigcalendar/react-big-calendar). This is a useful design boundary: date arithmetic/formatting should be centralized and tested, rather than leaking ad hoc parsing into each cell.

### Nextcloud Calendar — production breadth and density controls

[Nextcloud Calendar](https://github.com/nextcloud/calendar) is a production CalDAV app. Its current [package manifest](https://github.com/nextcloud/calendar/blob/main/package.json) shows that it builds its calendar UI on FullCalendar's Vue integration and includes both TimeGrid and list/month views. This makes it useful as an example of composing a mature grid into a real application with calendars, settings, editing, and broader workflow concerns, rather than as a separate time-grid engine. Nextcloud's [calendar settings source](https://github.com/nextcloud/calendar/blob/main/src/components/AppNavigation/Settings.vue) exposes a day/week density control, suggesting density should be a user-facing tuning choice in a full-featured calendar.

### DayFlow — visual and interaction inspiration, not a geometry authority

[DayFlow](https://github.com/dayflow-js/calendar) is an MIT-licensed multi-framework calendar with day, week, month, mobile layouts, event detail panels, and drag/resize examples. It is worth browsing for compact visual treatments and event interaction states. Its feature claims are project-owned README material; use it as inspiration, not as proof of a specific infinite-scroll architecture.

## Patterns to carry into Recount

These are recommendations inferred from the sources above, not requirements imposed by any one library:

1. **Make one day lane the primitive.** Each lane receives a date and timed records, and draws events against a shared vertical time scale. A day view is one lane; a week is the same lane repeated seven times. Keep the time gutter and scroll container outside the lane so they stay aligned and shared.
2. **Separate content range from viewport position.** Render the complete day range (or a deliberate configured range) and use scroll position only to choose the initial view. A useful default can open around the user's working hours, while still allowing access to midnight and late-night records. Add a “Today”/date jump that also chooses a useful vertical position.
3. **Use a fixed, predictable time coordinate system.** Define pixels-per-minute from a zoom/density setting; use slot intervals for grid/label cadence, and position records from exact start/end timestamps. Keep major hour rules stronger than subdivisions and avoid making every minor tick equally prominent.
4. **Share scroll state across the composed days.** A multi-day view should have one vertical scroll viewport around the day columns, so all lanes show the same time. Keep date headers fixed while that viewport scrolls; keep the time gutter aligned and visible. Horizontal date scrolling should preserve the vertical time position.
5. **Make current time live and contextual.** Render the now line only on today, position it from current local time, and update it while the view is open. Its line/dot should read as an overlay across the day lane without shifting event layout.
6. **Choose overlap behavior for record legibility.** For time tracking, overlapping entries may signal concurrent sources or bad data; ensure each remains discoverable. Use a deterministic cluster layout with minimum visible widths and stable ordering, and consider a detail affordance when many overlap. Do not silently cover one record with another.
7. **Design event cards around available height and width.** Keep the project/category cue, title, and start/end or duration hierarchy adaptable to short blocks and narrow columns. Test very short entries and overlapping clusters; FullCalendar's separate event hooks and React Big Calendar's iterative overlap fixes reinforce this as its own design problem.
8. **Avoid hard-coded seven-column compression.** Preserve a minimum useful day width and allow horizontal movement when the viewport cannot fit the requested number of days. On narrow layouts, a single day lane is the natural fallback.
9. **Treat date math and time zones as a shared foundation.** Centralize local date boundaries, formatting, and DST-aware conversion. A calendar day is not always exactly 24 elapsed hours; derive positions from local wall-clock time and verify spring-forward/fall-back days instead of assuming fixed-millisecond date increments.
10. **Keep direct navigation alongside scroll.** Previous/next date, date picker/jump, and Today make an indefinitely navigable surface understandable. Scroll is for nearby movement; controls are for orientation and distant jumps.

## Suggested implementation-reading order

1. Read the FullCalendar [TimeGrid and time-axis docs](https://fullcalendar.io/docs/slotDuration), especially scroll time, bounds, now indicator, event overlap, and day minimum width.
2. Inspect React Big Calendar [`TimeGrid.js`](https://github.com/bigcalendar/react-big-calendar/blob/master/src/TimeGrid.js) for a React decomposition of gutter, day lanes, and event layer.
3. Browse Nextcloud Calendar's [app source](https://github.com/nextcloud/calendar/tree/main/src) for how a production app wraps a third-party grid with density, settings, and workflow UI.
4. Browse DayFlow's [day-view examples](https://github.com/dayflow-js/calendar) for visual ideas, then validate geometry and edge cases against the more established grid implementations.

No application code was changed for this investigation.
