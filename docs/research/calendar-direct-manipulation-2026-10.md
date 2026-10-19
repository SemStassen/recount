# Calendar creation, movement, and resizing

Research date: 2026-10-16. Status: evidence and proposed design; no feature implementation or architecture decision. Question: how can Recount add native-feeling interval manipulation without replacing its calendar or introducing a client command runtime?

## Recommendation

Keep the current calendar and add a small Pointer Events adapter over a pure interaction model. Extend the existing calendar scale with explicit inverse hit mapping, use real UTC endpoints for interval arithmetic, and render a transient preview through the existing interval layout. Drag creation should seed the existing creation editor; movement and resizing should submit one sparse update on release.

The difficult part is the agreement between time, geometry, and gesture lifetime. Recount already has a sophisticated projection: day view is chronological; week view aligns wall-clock rows and splits repeated hours horizontally. Generic rectangular dragging does not own those semantics. This recommendation is an inference from the implementation and primary sources below, not a benchmark result.

## Evidence and limits

Inspected the working tree, including uncommitted changes, on the research date. Local links identify the inspected implementation; they are not commit-pinned snapshots. Read the calendar reference, frontend/time-zone/testing guides, architecture, and ADR-0003. No application code, dependencies, tests, or persisted entries were changed for this research.

Read-only UI inspection of the installed Recount app confirmed the day timeline's recorded/suggestion columns, shared time axis, and New time entry action. The installed build was not established to match this checkout, so source owns implementation claims. Native reference behavior below comes from Apple's first-party instructions, not measured drag sessions. No latency, activation-threshold usability, real-device touch, or screen-reader testing was performed. These limits matter: documentation establishes intended behavior, not how convincing Recount's eventual interaction will feel.

### What the current code establishes

| Evidence | Consequence for manipulation |
| --- | --- |
| [Timeline](../../packages/app-ui/src/features/time-tracking/calendar/calendar-timeline.tsx), [grid](../../packages/app-ui/src/features/time-tracking/calendar/calendar-time-grid.tsx), and [lanes](../../packages/app-ui/src/features/time-tracking/calendar/layout/calendar-lanes.ts) own shared tracks and one vertical scroller. Day view may have a separate suggestion lane. | Coordinate measurement and cross-day gesture lifetime belong above individual recorded cards. Register recorded lanes explicitly; suggestion space and the time axis are not creation/drop targets. |
| [Calendar scale](../../packages/app-ui/src/features/time-tracking/calendar/layout/calendar-time-scale.ts) owns forward instant projection, wall-time bands, clock-change overlays, and layout. It has no inverse hit API. Day scale length is actual elapsed minutes; week scale length is 1,440 wall minutes. | Add inverse mapping here, sharing the same occurrence facts. Do not implement another timezone interpretation in a React event handler. |
| The scale expands short entries to a **20-minute visual minimum before layout**. [Interval layout](../../packages/app-ui/src/features/time-tracking/calendar/layout/calendar-interval-layout.ts) then clips and separates overlaps. Its piece endpoints can therefore describe padded geometry. | Neither a card's height nor its layout-piece end is a reliable persisted endpoint. Keep the original entry's timestamps throughout the gesture. |
| [CalendarEntry](../../packages/app-ui/src/features/time-tracking/calendar/calendar-entry.tsx) is one button per interval, including stepped SVG surfaces. Its split surface uses painted-path pointer targeting. [Recorded lane](../../packages/app-ui/src/features/time-tracking/calendar/calendar-time-entries-lane.tsx) opens the update editor on click. | Preserve click/keyboard editing and path hit behavior. Never make the enclosing SVG bounding box an active target across visual gaps. Resize handles must identify an endpoint, not infer it from a rectangle edge. |
| [Panel](../../packages/app-ui/src/features/time-tracking/time-entry-editor/time-entry-panel.tsx) create state carries only a day. [Create form](../../packages/app-ui/src/features/time-tracking/time-entry-editor/use-time-entry-editor.ts) already accepts initial endpoint/project/activity values for suggestion review. | Add an explicit interval-seeded create intent and draft identity when implementing. Reuse ordinary creation, without pretending a calendar selection is a Work Suggestion. |
| [Form fields](../../packages/app-ui/src/features/time-tracking/time-entry-editor/time-entry-form-fields.tsx) offer 15-minute choices and a 24-elapsed-hour stop-choice window, while retaining the currently selected value. [Completed entry](../../packages/domain/src/time-tracking/time-entry/completed-time-entry.ts) allows stop equal to start and has no maximum duration. | Fifteen minutes is an appropriate initial interaction step, not a domain constraint. The picker window is not a reason to truncate existing long entries or reject zero-duration entries. |
| [Mutation atoms](../../packages/app-ui/src/atoms/time-tracking.ts) use Workspace context, response decoding, and Time Tracking reactivity keys through [Workspace RPC](../../packages/app-ui/src/atoms/workspace-rpc.ts). Mutation state remains shared. | Reuse these mutations. Keep the initiating gesture's pending/error identity locally; a shared mutation result alone is not a per-entry saving flag. |
| [RPC contract](../../packages/protocol/src/rpc/v1/time-tracking.ts), [API handler](../../apps/api/src/rpc/time-tracking.ts), and [operations](../../packages/domain/src/time-tracking/time-tracking-operations.ts) already support sparse endpoint patches. Operations lock/load, authorize, merge, validate, and persist. No expected-version field is present. | No new endpoint or operation is needed for basic manipulation. Row locking is not optimistic concurrency checking against the UI snapshot. |
| [Domain policy](../../packages/domain/src/time-tracking/policy.ts) permits owner updates. [Queries](../../packages/runtime-server/src/capabilities/time-tracking/time-tracking-queries.ts) list the actor's completed entries. | Manipulate Completed Time Entries. Do not silently turn a Timer or suggestion into a drag-editable record. |
| [App UI manifest](../../packages/app-ui/package.json) and [lockfile](../../bun.lock) include Motion 14.1.0; no FullCalendar, React Aria, or dnd-kit package was found in the lockfile search. | Compare direct events with the existing Motion option before introducing a new interaction dependency. |

### Primary external evidence

- **Native reference:** Apple documents dragging a range in day/week view followed by entering details, moving an event by dragging, and adjusting start/end through its top/bottom edge. This supports creation-to-editor handoff and both-endpoint resize. It does not specify Recount's snapping, minimum length, or DST behavior. [Calendar for Mac](https://support.apple.com/en-au/guide/calendar/icalwr13-events/mac).
- **Input lifecycle:** Pointer Events supplies pointer identity, capture, and cancellation across input devices. Capture redirects events, so target-lane detection must use coordinates. Treat unexpected capture loss as cancellation; normal capture release after successful pointer-up must not cancel the submitted operation. Keyboard behavior remains separate. `touch-action` is determined at gesture start; switching it after a long press cannot take over an already established scroll gesture. [Pointer Events Level 3, dated Recommendation](https://www.w3.org/TR/2026/REC-pointerevents3-20260630/).
- **Activation and snapping:** FullCalendar exposes separate selection/entry movement thresholds; entry dragging defaults to 5 CSS pixels. Its snap interval is configurable independently of the interaction. These are useful starting references, not evidence that 5 pixels or a particular time interval is optimal for Recount. [Entry threshold](https://fullcalendar.io/docs/eventDragMinDistance), [selection threshold](https://fullcalendar.io/docs/selectMinDistance), [snap interval](https://fullcalendar.io/docs/snapDuration).
- **Preview and persistence:** FullCalendar provides selection mirrors, drag scrolling, and old/new values plus a revert hook on drop. These demonstrate separate preview, scrolling, and completion concerns; they do not require Recount to optimistically mutate its query cache. [Selection mirror](https://fullcalendar.io/docs/selectMirror), [scrolling](https://fullcalendar.io/docs/dragScroll), [completion](https://fullcalendar.io/docs/eventDrop).
- **Source structure:** FullCalendar's tagged resize implementation separates dragging, calendar hits, endpoint mutation, validity, and preview. The decomposition is relevant; its calendar event-store architecture is not a required dependency. This source is v6.1.19, while the live documentation currently identifies v7; do not mix their integration APIs. [Tagged resize source](https://github.com/fullcalendar/fullcalendar/blob/v6.1.19/packages/interaction/src/interactions/EventResizing.ts).
- **Existing library option:** Motion exposes drag lifecycle, manual initiation, configurable activation distance, and cancellation. It also provides elastic/physical dragging. For interval edits those effects would need disabling; the calendar would still own time mapping and resize semantics. Current online documentation is not proof every API is present in the locked build. [Drag controls](https://motion.dev/docs/react-use-drag-controls), [dragging](https://motion.dev/docs/react-drag), [component options](https://motion.dev/docs/react-motion-component).
- **Alternative primitive:** React Aria `useMove` normalizes continuous pointer/arrow-key deltas; `useDrag` concerns transfer to drop targets. Neither supplies calendar time semantics. [useMove](https://react-aria.adobe.com/useMove), [useDrag](https://react-aria.adobe.com/useDrag).
- **Independent accessibility criterion:** WCAG 2.5.7 requires a single-pointer alternative that does not require dragging. Keyboard accessibility is a separate requirement. Click/tap-accessible start/end form controls are therefore important even if keyboard movement is added. [Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements).

## Proposed interaction contract

All choices in this section are recommendations to validate, not existing behavior or accepted policy.

| Gesture | Activation and preview | Completion |
| --- | --- | --- |
| Create | Primary mouse/pen press in empty recorded-lane space, then 5 CSS pixels of travel. Fix the initial instant; extend toward the pointer in either direction. Order the resulting UTC endpoints and show times plus elapsed duration. | On valid release, open an interval-seeded create editor with null Project/Activity. Save only when the user submits that form. A background click without activation does nothing. Keep the explicit New time entry action. |
| Move | Press an existing entry body, activate after the same threshold, preserve its real elapsed duration and where it was grabbed. Use one linked preview across every visible day/piece of that entry. | One sparse update containing both endpoints. A press/release below threshold retains the existing editor click. An activated drag suppresses only its corresponding synthetic click. |
| Resize start/end | Explicit start/end grips on a selected or hovered recorded entry. Each grip carries entry ID and endpoint identity. Only the selected endpoint changes. | One sparse update containing that endpoint. Clamp at the fixed endpoint rather than swapping the gesture into the other resize mode. Zero duration remains legal. |

Do not put interactive grip buttons inside the existing entry button. Use sibling controls in an entry wrapper, preserving one main edit target and separately named grips. Show grips only where the real endpoint is visible; a midnight continuation is not a new start/end. In week view, chronological end may be visually above start during a repeated hour. Place grips by endpoint identity and occurrence, not the top/bottom of the joined bounding box.

For a short entry, expose selected grips at the actual projected endpoints, with enlarged hit areas and exact time feedback. Keep the padded body for readability. If the grips cannot be made distinguishable at narrow widths, retain form editing there instead of changing stored duration to make room. Validate this precise issue in the focused experiment below.

### Snapping and interval arithmetic

- Start with a shared **15-minute step**, independent of the displayed hour lines. Keep it in one calendar interaction policy. Do not introduce modifier-key bypasses or more snap settings before a concrete need.
- Creation: snap the anchor down and the moving endpoint to the nearest valid step; use a one-step range if activation otherwise yields identical endpoints. After sorting, require at least one step for gesture-created intervals. This is a creation affordance, not a domain minimum.
- Move: quantize the elapsed delta from the original pointer anchor, then add it to both original endpoints. Preserve non-grid timestamps and seconds rather than rounding the original entry. Thus an entry at 09:07 moves by 15 minutes to 09:22. This deliberate relative-snap policy avoids a small initial drag unexpectedly changing existing precision.
- Resize: quantize the elapsed pointer delta and add it to the original selected endpoint, clamping against its fixed opposite endpoint. Starting a resize must not jump a five-minute entry to the padded twenty-minute edge. Unchanged intervals generate no mutation.
- Existing arbitrary/long/zero-duration intervals remain editable. Do not equate a 20-minute visual minimum with any snap step, data validation rule, or minimum actual duration.

### Coordinates, days, and clock changes

Use `clientX/clientY` against the current **full lane content** rectangle: `yFraction = (clientY - laneRect.top) / laneRect.height`. Its top already changes with scrolling; do not add scrollTop again. If implementing with a viewport rectangle instead, add scrollTop exactly once. Keep one convention and test it. Pointer capture changes event targets, not these coordinates.

Extend `createCalendarScale` conceptually with `hitTestPosition` accepting normalized lane coordinates and boundary intent, returning a resolved UTC instant plus occurrence identity, or an explicit invalid reason such as skipped time/outside. Keep snapping a separate operation so raw hit tests can also validate forward/inverse agreement. The browser adapter owns element measurement; the scale owns time. [Existing scale](../../packages/app-ui/src/features/time-tracking/calendar/layout/calendar-time-scale.ts), [time-zone rules](../guides/time-zones.md).

In day view, unsnapped instant = day-start instant + vertical fraction × actual day duration. This naturally distinguishes both repeated occurrences and removes a skipped range. In week view, vertical fraction gives wall-clock minutes; find the existing band, then use horizontal position **within the whole date's recorded lane** to select its reserved occurrence. Overlap collision columns do not select occurrences. Resolve the instant from that occurrence's UTC start plus local minutes within the band. Never parse a displayed clock label back into a timestamp.

For week-view skipped bands, show an invalid target and do not submit there; retain the last valid preview with an unavailable-time indication. Leaving the gap can resume the same gesture. A selection may span the gap using valid endpoints; its actual duration is their UTC difference. For repeated bands, show the UTC offset in feedback and preserve the chosen occurrence through snapping. Revalidate a snapped value at band boundaries rather than silently changing occurrence.

Handle exclusive day-end explicitly: the bottom boundary can be the next day's midnight as a creation/resize **stop**, while an ordinary start hit must resolve inside its date. At an offset transition, an end grip may need the occurrence immediately before the endpoint (the rendering uses an exclusive stop); do not use the following occurrence's visual position accidentally. This needs endpoint-aware projection as well as inverse hit mapping.

Creation may span visible recorded dates in week view; sort endpoints chronologically, not by screen direction. Movement may shift an entry across visible dates while preserving its full interval, including portions outside the viewport. Never truncate data to the visible day. No hover-to-navigate to another week is necessary: the editor remains available for dates outside the current view. Release over the header, time axis, suggestion lane, or outside the calendar cancels rather than silently clamping to a different target.

Worked checks derived from the existing [clock-change fixtures](../../packages/app-ui/tests/calendar/layout/clock-change-layout.test.ts):

| Case | Required result |
| --- | --- |
| Amsterdam, 2026-10-25, week view, 02:15 in left/right occurrence | UTC 00:15 / UTC 01:15 respectively; same vertical position, distinct instants. |
| UTC 00:45–01:15 that day | Thirty elapsed minutes, although labels read 02:45–02:15. Resize grips follow chronological endpoint identity. |
| Amsterdam, 2026-03-29, week view, 02:30 | Invalid target. A valid 01:45–03:15 local interval is thirty elapsed minutes. |
| A five-minute interval drawn with a twenty-minute minimum | No jump on grab; move preserves five minutes; resize starts from its real stop. |
| An overnight entry grabbed on its next-day continuation | Movement retains the offset between the grabbed instant and original start, and preserves the complete duration. |

### Scroll, cancellation, and touch

Autoscroll the existing vertical scroller near its viewport edges using one animation-frame loop, with speed increasing toward the edge. Disable smooth scrolling for this controlled operation. Remeasure/recompute the hit after scrolling even if the pointer is stationary. Stop scrolling on every terminal path; no second scroll container is needed.

Escape, pointercancel, unexpected lost capture, window deactivation, route/Workspace/day/view/zone changes, or unmount cancels a pre-submit gesture with no mutation. Track one pointer ID; ignore other pointers. Capture on a stable calendar element, not on a card that preview layout may replace. Keep the original snapshot and suppression flag until pointer-up/cancel cleanup has completed.

For initial touch behavior, retain scrolling and tap-to-editor; do not blanket `touch-action: none` across the timeline. If touch manipulation is required for the first release, use an explicit selected/armed editing affordance whose handles have the appropriate touch action **before the next contact**. A long-press timer alone cannot safely switch a vertical scroll surface into a captured drag. This is a product decision to settle before claiming touch parity, grounded in the Pointer Events source above.

## Recommended ownership and structures

These are proposed colocated files, not a requirement to create an abstraction for each callback. Keep the feature under `packages/app-ui/src/features/time-tracking/calendar/`; shared domain workflows remain runtime-agnostic.

| Owner | Responsibility and narrow interface |
| --- | --- |
| Existing `calendar-time-scale.ts` | Forward/endpoint projection and inverse hit resolution from the same bands. No DOM, pointer listeners, mutation calls, or query state. |
| Proposed `calendar-interaction.ts` | Pure gesture state/transitions and interval proposals. Accept resolved hits/events plus original endpoints and snap policy; return next state and a terminal intent. No pixels, React, transport, or service Layers. |
| Proposed `use-calendar-interaction.ts` | One controller per mounted timeline: pointer activation/capture, coordinate measurement, recorded-lane registration, scrolling, click suppression, and cleanup. Refs hold raw pointer/DOM facts; publish at most one visual update per frame. |
| Proposed `calendar-interaction-preview.tsx` | Render the proposed interval via the scale/layout, exact time/offset/duration feedback, invalid-target and saving states. Avoid independent rectangle/time arithmetic. |
| Existing timeline/recorded lane/entry | Timeline provides controller scope; recorded lanes register geometry; cards identify entry/body/grip targets and preserve existing edit behavior. Suggestions remain review-only. |
| Existing editor and mutation atoms | Create intent seeds the editor; move/resize intents call `updateTimeEntryMutation` with sparse endpoints through the existing Workspace hook. Persisted authority remains on the server. |

Use a discriminated state model rather than independent `isDragging`, `isResizing`, and `isCreating` booleans:

`idle → pressed → creating | moving | resizing → create-editor handoff | saving → idle`

Before submission, cancellation returns to idle. Invalid hits are a property of an active gesture, not another unrelated boolean state machine. `pressed` records pointer identity, original entry (if any), endpoint mode, scope, pointer-anchor instant, and original client position. Active state adds the proposed interval and target validity. `saving` holds the immutable submitted intent and its request identity. No gesture state belongs in `calendarSelectionAtom` or the server-backed entry query.

Keep source-card collision layout stable during the gesture and draw a separately projected preview above it; dim the original pieces together. Lay out the preview against the stationary entries if collision context is needed, but do not repeatedly reassign every stationary card while the pointer moves. The preview uses the candidate UTC interval and ordinary projection, not a CSS translation of the old card. This avoids confusing jumps between occurrence/collision columns. Check narrow overlap cases before finalizing the preview's width policy.

## Persistence, races, and recovery

[ADR-0003](../adr/0003-defer-optimistic-runtime-preserve-command-seam.md) allows server-backed mutations and defers prediction, queues, retries, and reconciliation. An uncommitted interval preview is UI state. It must not run domain operations locally, patch the authoritative query cache, enqueue Commands, or invent a synchronization service.

On valid move/resize release, stop input handling, freeze the submitted interval, show a clearly pending preview, and issue exactly one update. Serialize calendar submissions initially because the mutation wrapper shares state; also block editing the pending entry through the panel. This is a transient UI guard, not a delivery queue. Creation hands off to the existing form and its ordinary explicit submission.

On success, use the decoded server result as confirmation. Verify how the existing mutation's reactivity invalidation hands off to the list subscription; retain a visibly confirmed result only as needed to bridge that refresh, scoped to this request, then discard it. Do not let a stale query briefly redraw the old time or let a local overlay indefinitely hide a failed refresh. Test delayed refresh as a specific implementation concern rather than assuming the wrapper guarantees ordering.

On a definitive rejection, discard the pending proposal, show the current server-backed entry, and surface a visible failure with access to the editor. Current create/update forms log results to the console; that is not sufficient feedback for direct manipulation. Preserve a rejected creation draft for correction. After an ambiguous network failure, refresh/read before inviting a repeat; no automatic replay. In particular, an unacknowledged create may already have persisted, so resubmission can duplicate it.

Before release, compare the relevant entry with the original snapshot. Cancel if its endpoints changed or it disappeared; keep unrelated refreshed fields through the sparse patch. If an editor is dirty for the same entry, require finishing or discarding that edit before dragging it, so a stale form cannot later overwrite the result. These UI checks reduce accidental overwrites but cannot close a race after the check: the API has no expected version. Do not claim conflict-safe editing without a separately justified server concurrency design.

Scope cleanup can remove a preview and ignore late UI effects; it cannot establish that an already-sent request was rolled back. Capture the original Workspace in the submission, and never let completion mutate a new Workspace's UI or open a stale editor. Escape cancels before submission; after submission it is not an undo command. General undo is outside this research recommendation.

## Approach comparison

| Approach | What it supplies | Recount fit and cost |
| --- | --- | --- |
| **Direct Pointer Events + pure calendar model** | Exact lifecycle/capture control without another dependency. | Recommended. All three gestures can use the same state and hit model. We must implement activation, scrolling, cleanup, and accessibility alternatives explicitly. |
| Existing Motion controls | Gesture normalization and lifecycle on an already installed dependency. | Credible fallback if a small spike shows simpler capture/cancellation integration. Disable momentum/elasticity. Generic pixel constraints/transforms cannot replace UTC proposals and split-surface projection. It provides no decisive simplification for creation plus endpoint resize yet. |
| FullCalendar interaction stack | Integrated calendar selection, move/resize, snapping, mirrors, and scroll behavior. | Replacing the renderer would expand the task and require proving parity with Recount's elapsed-day axis, repeated-hour lanes, and stepped surfaces. No supported drop-in path for attaching only that calendar-specific interaction stack to this renderer was established. Use it as a source/reference, not an immediate migration. |

React Aria `useMove` is worth reconsidering if the app adopts that interaction stack for other concrete needs. Adding a transfer-oriented DnD framework solely for this feature still leaves the hard time semantics untouched. Prefer one gesture owner; do not combine Motion movement, a separate resize library, and custom background selection.

Change the recommendation if a focused experiment shows direct capture/scroll cleanup is substantially more complex than an existing adapter, or if the product elects to replace calendar projections with a library's standard views. Neither condition is established today.

## Independent acceptance evidence

Correctness requires three kinds of evidence: interval/projection invariants, real browser lifecycle behavior, and observed usability. A pleasing animation alone does not establish timestamp correctness; pure tests alone do not establish browser capture, focus, or scroll behavior.

| Scenario | Observable acceptance criterion |
| --- | --- |
| Click versus move | Below-threshold entry click opens the editor once; activated drag opens it zero times. Non-primary buttons and unrelated pointers do not submit. |
| Creation | Upward/downward and cross-visible-date drags seed exactly the displayed interval. No mutation occurs until form submission; cancel creates nothing. Repeating creation produces a fresh form draft. |
| Movement | Duration, ID, Project, and Activity remain unchanged. Off-grid timestamps retain precision. Release at the original snapped result sends nothing. |
| Resizing | Only the named endpoint changes; crossing cannot invert the interval. Short and zero-duration entries are not expanded by grabbing them. Continuations expose no false endpoint. |
| Time geometry | Forward/inverse mapping agrees within a documented numerical tolerance at unambiguous points; both repeated-hour lanes resolve distinctly; gap hits are invalid. Test Amsterdam spring/autumn plus Lord Howe's half-hour transition and Cairo's repeated final hour from existing fixtures. |
| Boundaries | Midnight stop, overnight continuation movement, and intervals longer than one day retain their real endpoints. Day clipping changes rendering only. |
| Scroll and capture | Holding the pointer near an edge scrolls and updates the time; stopping/cancelling stops the loop. Pointer leaving a card does not lose the gesture. Releasing in invalid space never saves. |
| Cancellation and lifetime | Escape, browser cancellation, navigation, zone/view/Workspace changes, and unmount before submit leave persisted data unchanged. Normal post-release lost capture does not erase a valid save. |
| Persistence | Network inspection shows one sparse update per completion. Saved/query endpoints match preview. Rejection, delayed refresh, deletion during drag, and ambiguous network failure all produce visible, truthful states. |
| Accessibility | New-entry and entry-edit flows work with click/tap and keyboard alone, including endpoint selection and submission. Focus remains usable after completion/cancel; saving/failure is announced without flooding announcements on every pixel. No nested buttons or invisible active gaps. |
| Feel | Short, overlapping, split, and continued entries can be grabbed without a time jump or accidental resize; pointer feedback tracks without obvious lag or a layout cascade. Observe this on both Electron and the web, then profile any visible lag. |

For implementation verification, reuse [clock-change layout tests](../../packages/app-ui/tests/calendar/layout/clock-change-layout.test.ts), [surface tests](../../packages/app-ui/src/features/time-tracking/calendar/layout/calendar-entry-surface.test.ts), [date-time tests](../../packages/app-ui/src/lib/utils/date-time.test.ts), and [ownership coverage](../../packages/runtime-server/tests/time-tracking/ownership.test.ts). Add focused lasting coverage for the new inverse mapping, pure interval transitions, and nontrivial cancellation/submission integrity; avoid fixtures or browser-test infrastructure solely to mirror UI callbacks. Existing geometry tests do not cover pointer interaction.

Use DevTools event/network inspection and controlled manual browser scenarios for capture, focus, scroll, rejection, and latency. Use a temporary delayed/rejected transport only in a disposable development setup when implementing. Run `vp check` and `vp run @recount/app-ui#test`; use `vp run ready` for full verification when appropriate. No new tests are needed for this research-only change.

## Focused next steps and remaining decisions

1. Settle three product choices: creation hands off to the editor (recommended) versus immediate unassigned save; relative 15-minute movement snapping versus absolute clock-grid alignment; and whether touch dragging is required initially or tap/form editing is sufficient. Defaults above make the design concrete without declaring those choices accepted.
2. If implementation proceeds, first define inverse-hit/endpoint-boundary results and exercise existing DST fixtures. This determines the core seam before adding browser gestures.
3. Only if uncertain, build a disposable, nonpersisting experiment using the real scale/card geometry: a five-minute padded card, a continued overnight card, both repeated-hour occurrences, and stationary-pointer autoscroll. Check grip distinguishability, no-jump anchoring, and stable capture during preview changes. This research did not build that prototype.
4. Implement one controller and preview, then integrate interval-seeded creation and sparse update completion with visible success/failure. Verify the shared mutation's concurrency and refresh ordering before allowing successive submissions.
5. Validate the acceptance matrix in web and Electron. If touch manipulation is in scope, validate its activation on a real touch device before claiming parity. Record only newly established decisions in their proper owner; this note remains evidence/proposal until then.

No calendar-library migration, optimistic-runtime work, recurrence, multi-entry dragging, undo stack, new timer behavior, or backend versioning is needed to start this focused feature. The unresolved concurrency limit remains explicit rather than being hidden by a responsive preview.
