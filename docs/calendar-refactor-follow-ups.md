# Calendar refactor follow-ups

Recorded 10 October 2026. The proposals from the calendar structure review below are now implemented. They do not authorize further changes to suggestion retention, cancellation, or time-zone behavior.

Implemented proposals: shared per-day scale (1), one lane description (2), grouped entry rendering (3), numeric geometry with chronologically ordered segments (4), and focused suggestion reads/actions with one in-memory list and explicit cleanup (5). The page now renders `<CalendarTimeline />`; the timeline owns headers, bodies, and grid tracks. See the [calendar guide](../packages/interface/src/features/time-tracking/calendar/README.md) for the current structure, interfaces, and suggestion lifetime.

## Implemented: Separate offset-transition discovery from calendar rendering

**Original problem:** [Developer clock presets](../packages/interface/src/components/developer-tools/clock-presets.ts) discovered time-zone transitions by interpreting calendar clock bands. Development tooling therefore depended on visual layout knowledge and missed forward changes that skip the final hour of a date.

**Implementation:** [getOffsetTransitions](../packages/interface/src/lib/utils/date-time.ts) discovers exact transition instants and before/after offsets. Calendar band construction and developer presets both consume that result; calendar presentation is not the source of time-zone facts. Presets include the next day's start when searching so changes at that boundary are not lost.

**Benefit:** Transition correctness has one owner, while the calendar decides how transitions appear. Developer presets no longer need to know about skipped/repeated visual bands.

**Guardrails:** Use the installed Effect DateTime/Duration APIs. Preserve fixed-offset behavior, forward/backward filtering, already-passed transition handling, and half-hour changes. Avoid general-purpose scheduling infrastructure or a new time library.

**Verification:** Existing clock-preset and scale coverage exercises both consumers, including final-hour transitions and half-hour changes.

Keep verification proportional to each change. Run `vp check` and relevant existing tests; use `vp run ready` for full verification. Do not widen into the deferred client command runtime.
