# Calendar DST interface examples

Researched 9 October 2026. Question: which calendar interfaces distinguish skipped and repeated clock hours, and what precedent exists for keeping week-view clock rows aligned? These are external evidence and unresolved design comparisons, not Recount implementation policy.

## Strongest findings

### New Outlook: explicit transition hours and multiple week-view time bars

Microsoft's [October 2025 calendar update](https://support.microsoft.com/en-gb/outlook/daylight-saving-time-in-new-outlook-calendar) documents duplicated or omitted hours on the time bar, with information notifications. When the transition is the first day displayed, it shows two time bars: one for the transition day and one for the remaining days. A transition in the middle produces three bars, separating before, transition, and after. The page includes a week-view screenshot. Event details show actual duration across the change. Microsoft also acknowledges that scheduling across the transition can still produce unexpected behavior.

This is the strongest documented shipped visual example found. It establishes explicit discontinuities and per-period axes, but does not establish Recount's side-by-side repeated-hour lanes.

### Google Calendar: explicit timezone context, unverified repeated-hour geometry

Google's [timezone help](https://support.google.com/calendar/answer/37064?hl=en) documents UTC conversion when creating events and local-time display. Its editor allows separate start and end time zones; additional display zones appear beside the grid. This is useful precedent for making time context available in the editor. It does not document how two occurrences of the same local hour are selected or drawn, so no grid-specific conclusion follows.

### Clockify: prohibit missing times, allow repeated times

The indexed official [Clockify troubleshooting article](https://clockify.me/help/troubleshooting/improving-time-tracking-in-clockify) says missing-hour times cannot be selected and repeated-hour times can be selected. It does not explain how to select the first versus second occurrence or show calendar geometry. The search engine returned the article's cached content, but a direct fetch returned 404 during this research; treat it as historical documentation rather than verified current behavior.

### Microsoft input-design guidance: let users resolve ambiguity

Separate from Outlook product evidence, Microsoft's [.NET guidance](https://learn.microsoft.com/en-us/dotnet/standard/datetime/let-users-resolve-ambiguous-times) describes detecting ambiguous input and letting users select an offset. It recommends identifying standard versus daylight time because numeric offsets alone may be unclear. For a Recount prototype, labels such as “02:15 — first occurrence (UTC+02)” and “02:15 — second occurrence (UTC+01)” are a proposal informed by that guidance, not copied product behavior.

### Thunderbird: the same split-hour design was proposed, but is not shipped evidence

Mozilla's [calendar bug 1797693](https://bugzilla.mozilla.org/show_bug.cgi?id=1797693) reports events displayed an hour late on transition days while their editor and tooltip show the correct time. The issue was marked confirmed and remains open in the retrieved page. A report identifies version 128.5.0esr; this investigation did not reproduce a current Thunderbird build.

Comments 7 and 11 discuss the precise design tradeoff relevant to Recount: a 25-hour day grid fits elapsed time, but complicates a week containing ordinary days. Comment 11 proposes keeping common rows, splitting the autumn transition cell left/right, and greying out the spring transition cell. This is a contributor proposal, not a documented implemented feature. The discussion also includes a 30-minute event whose end wall-clock time is earlier than its start.

Use this as independent precedent for the proposed split-cell design and as evidence that mixing elapsed geometry with a conventional clock axis can misplace every later event.

### DayPilot Scheduler: deliberately ignore transition discontinuities

DayPilot's maintained [time-zone documentation](https://doc.daypilot.org/scheduler/time-zones/) explicitly describes its Scheduler as using an idealized continuous zone backed by GMT. Applications typically present that axis as local time. It acknowledges that events spanning a DST transition are inaccurate under this convention, and recommends preconverted date/time strings without zone specifiers.

This is a clear alternative product choice: keep a simple uniform schedule, accept transition limitations. The source describes **Scheduler**; it does not prove every DayPilot Calendar product uses identical rendering. It is unsuitable as a correctness precedent for recording exact worked duration.

### FullCalendar v6: a shared uniform wall-clock grid

In the version-pinned [v6.1.19 slot builder](https://github.com/fullcalendar/fullcalendar/blob/v6.1.19/packages/timegrid/src/time-slat-meta.ts), slots derive from minimum/maximum time durations and a synthetic day, rather than the dates of individual columns. The [grid component](https://github.com/fullcalendar/fullcalendar/blob/v6.1.19/packages/timegrid/src/TimeColsSlats.tsx) renders one shared slot table across its columns. This supports the inference that v6 TimeGrid preserves a common clock axis, rather than independently lengthening transition-day columns.

Current documentation defaults to [00:00 minimum](https://fullcalendar.io/docs/slotMinTime) and [24:00 exclusive maximum](https://fullcalendar.io/docs/slotMaxTime), and distinguishes [local, UTC, and named display zones](https://fullcalendar.io/docs/timeZone). These settings alone do not document how users choose between repeated-hour occurrences. Current v7 rendering was not source-verified here; do not generalize the v6 inference to every version or to the separate resource Timeline view.

### React Big Calendar: date-adapter behavior matters

Its [TimeSlots source](https://github.com/bigcalendar/react-big-calendar/blob/master/src/utils/TimeSlots.js) delegates total minutes, slot construction, and DST position corrections to the selected localizer. The [default localizer](https://github.com/bigcalendar/react-big-calendar/blob/master/src/localizer.js) compensates elapsed differences using timezone-offset changes and constructs slots using local clock fields. That is consistent with preserving wall-clock positioning; it does not establish a complete two-occurrence selection interface.

[Issue 2706](https://github.com/bigcalendar/react-big-calendar/issues/2706), opened January 2025 and still open in the retrieved page, reports 23/25-hour display and links to the project's own daylight-saving example. The reporter expects uniform 24-hour display. This is a report about a particular configuration, not proof that every supported localizer renders 23/25 hours, nor evidence of an accepted product design.

### DHTMLX: current limitation rather than a model to copy

In its [March 2026 support thread](https://forum.dhtmlx.com/t/scheduler-isonedayevent-bug/79585), a Scheduler 7.2.6 Professional user reports a single fall-back day being classified as multiple days because its elapsed span exceeds 24 hours. A vendor reply acknowledges incomplete DST handling and says no workaround or fix timeline was available at that time. This is a version-specific limitation, not a current universal verdict.

Syncfusion's [Scheduler SDK overview](https://www.syncfusion.com/scheduler-sdk/event-management) claims automatic time-zone and daylight-saving adjustment. It does not explain repeated-hour grid geometry or occurrence selection, so it is too broad to justify a concrete visual design.

## Implications and limits

The evidence supports several distinct choices, not one industry standard: uniform clock grids, explicit discontinuities, and deliberately idealized schedules. Time-zone conversion support is insufficient evidence of a correct repeated-hour editing interface.

For Recount, the split-cell precedent is useful because accurate elapsed duration and aligned week rows both matter. This remains a design proposal. A comparison prototype should include an entry wholly in the first occurrence, wholly in the second occurrence, and one crossing backwards in clock labels, then test drag selection and reading duration. This research did not run third-party calendar applications or establish market prevalence.
