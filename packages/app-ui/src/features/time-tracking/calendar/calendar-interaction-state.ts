import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import { DateTime, Exit } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";
import type { AtomRegistry } from "effect/reactivity";

import { changedValues } from "#lib/utils/changed-values.ts";

import { encodeTimeEntryInterval } from "../time-entry-editor/time-entry-editor-interval.ts";
import {
  timeEntryEditorActionAtom,
  timeEntryPanelAtom,
  timeEntryEditorPreviewAtom,
  timeEntryGestureWriteAtom,
} from "../time-entry-editor/time-entry-editor-state.ts";
import {
  hasSameCalendarInterval,
  proposeCalendarInterval,
} from "./calendar-interaction.ts";
import type {
  CalendarInteractionDraft,
  CalendarInteractionHit,
  CalendarInteractionIntent,
  CalendarInteractionInterval,
  CalendarInteractionMode,
} from "./calendar-interaction.ts";
import { calendarSelectionAtom } from "./calendar-state.ts";
import { createCalendarScale, getCalendarDays } from "./calendar-time-scale.ts";

interface CalendarGesture extends CalendarInteractionIntent {
  readonly id: TimeEntryId;
  readonly source: CompletedTimeEntry | null;
  readonly previewId: TimeEntryId | null;
  readonly scope: string;
  readonly isActive: boolean;
  readonly hasHit: boolean;
  readonly proposal: CalendarInteractionInterval;
}

interface InteractionState {
  readonly generation: number;
  readonly scope: string;
  readonly gesture: CalendarGesture | null;
  readonly draft: CalendarInteractionDraft | null;
  readonly status: string;
}

const interactionState = Atom.make<InteractionState>({
  generation: 0,
  scope: "",
  gesture: null,
  draft: null,
  status: "",
}).pipe(Atom.keepAlive);

const scopeOf = (selection: ReturnType<typeof readSelection>) =>
  `${selection.focusedDay.epochMilliseconds}:${DateTime.zoneToString(selection.focusedDay.zone)}:${selection.view}`;

function readSelection(registry: AtomRegistry.AtomRegistry) {
  return registry.get(calendarSelectionAtom);
}

export const calendarProjectionsAtom = Atom.make((get) => {
  const selection = get(calendarSelectionAtom);

  return getCalendarDays(selection.focusedDay, selection.view).map((day) => ({
    day,
    scale: createCalendarScale(day, selection.view),
  }));
});

function getVisibleDraft(
  draft: CalendarInteractionDraft | null,
  scope: string,
  entries: ReadonlyArray<CompletedTimeEntry>,
  hasSettledRead: boolean
) {
  if (!draft || draft.scope !== scope) {
    return null;
  }

  if (draft.phase !== "confirmed") {
    return draft;
  }

  const entry = entries.find((candidate) => candidate.id === draft.id);

  if (entry && hasSameCalendarInterval(entry, draft)) {
    return null;
  }

  return hasSettledRead && entries !== draft.readBaseline ? null : draft;
}

/** Shared preview and write availability are derived, never mirrored into React state. */
interface CalendarReads {
  readonly entries: Atom.Atom<
    AsyncResult.AsyncResult<ReadonlyArray<CompletedTimeEntry>, unknown>
  >;
  readonly pending: Atom.Atom<boolean>;
}

export interface CalendarInteractionSnapshot {
  readonly scope: string;
  readonly draft: CalendarInteractionDraft | null;
  readonly timeEntries: ReadonlyArray<CompletedTimeEntry>;
  readonly isBusy: boolean;
  readonly status: string;
}

export function createCalendarInteractionModel(reads: CalendarReads) {
  const view = Atom.make<CalendarInteractionSnapshot>((get) => {
    const selection = get(calendarSelectionAtom);
    const scope = scopeOf(selection);
    const result = get(reads.entries);
    const timeEntries = result.pipe(AsyncResult.getOrElse(() => []));
    const state = get(interactionState);

    let draft = getVisibleDraft(
      state.draft,
      scope,
      timeEntries,
      AsyncResult.isSuccess(result) && !result.waiting
    );

    const preview = get(timeEntryEditorPreviewAtom);

    if (!draft && preview) {
      draft = {
        id: preview.id,
        scope,
        startedAt: DateTime.makeUnsafe(preview.interval.startedAt),
        stoppedAt: DateTime.makeUnsafe(preview.interval.stoppedAt),
        source: preview.source,
        phase: preview.phase,
        readBaseline: timeEntries,
      };
    }

    let status = state.scope === scope ? state.status : "";

    if (draft?.phase === "confirmed" && AsyncResult.isFailure(result)) {
      status =
        "Saved, but the calendar could not refresh. Reload before making another drag edit.";
    }

    return {
      scope,
      draft,
      timeEntries,
      isBusy: get(reads.pending) || draft?.phase === "confirmed",
      status,
    };
  });

  return {
    view,
    bind: (registry: AtomRegistry.AtomRegistry, submit: SubmitUpdate) =>
      createCalendarInteraction(registry, reads, view, submit),
  };
}

export interface CalendarPointerTarget {
  readonly mode: CalendarInteractionMode;
  readonly entryId?: string | undefined;
}

type SubmitUpdate = (input: {
  readonly payload: {
    readonly id: TimeEntryId;
    readonly patch: Partial<
      Pick<CompletedTimeEntry, "startedAt" | "stoppedAt">
    >;
  };
}) => Promise<Exit.Exit<CompletedTimeEntry, unknown>>;

/** Atom transitions own editing policy; the caller supplies only the existing RPC invocation. */
function createCalendarInteraction(
  registry: AtomRegistry.AtomRegistry,
  reads: CalendarReads,
  viewAtom: Atom.Atom<CalendarInteractionSnapshot>,
  submit: SubmitUpdate
) {
  const state = () => registry.get(interactionState);
  const snapshot = () => registry.get(viewAtom);

  function setStatus(status: string) {
    registry.update(interactionState, (previous) =>
      previous.status === status ? previous : { ...previous, status }
    );
  }

  function setInterval(
    current: CalendarGesture,
    interval: CalendarInteractionInterval
  ) {
    const owner = registry.get(timeEntryPanelAtom);

    if (
      !(
        (owner.kind === "create" &&
          owner.previewId === current.previewId &&
          current.previewId !== null) ||
        (owner.kind === "update" && owner.timeEntry.id === current.id)
      )
    ) {
      return;
    }

    registry.set(timeEntryEditorActionAtom, {
      type: "interval",
      owner,
      interval: encodeTimeEntryInterval(interval),
    });
  }

  function cancel(status = "Drag cancelled") {
    const current = state().gesture;

    if (!current) {
      return;
    }

    // Reconciliation must see the rollback before adopting a refreshed baseline.
    if (current.isActive && (current.previewId || current.source)) {
      setInterval(current, current.original);
    }

    registry.update(interactionState, (previous): InteractionState => ({
      ...previous,
      gesture: null,
      draft: null,
      status: current.isActive ? status : previous.status,
    }));
  }

  function hasCurrentSource(current: CalendarGesture) {
    const result = registry.get(reads.entries);

    if (current.scope !== snapshot().scope || !AsyncResult.isSuccess(result)) {
      return false;
    }

    const panel = registry.get(timeEntryPanelAtom);

    if (current.previewId) {
      return panel.kind === "create" && panel.previewId === current.previewId;
    }

    if (!current.source) {
      return true;
    }

    const source = result.value.find((entry) => entry.id === current.id);

    return (
      source !== undefined && hasSameCalendarInterval(source, current.source)
    );
  }

  function openUpdate(current: CalendarGesture) {
    const panel = registry.get(timeEntryPanelAtom);

    if (
      !current.source ||
      (panel.kind === "update" && panel.timeEntry.id === current.id)
    ) {
      return;
    }

    registry.set(timeEntryEditorActionAtom, {
      type: "open",
      panel: {
        kind: "update",
        timeEntry: current.source,
        zone: readSelection(registry).focusedDay.zone,
        previewInterval: encodeTimeEntryInterval(current.proposal),
      },
    });
  }

  function canBegin(view: CalendarInteractionSnapshot) {
    return (
      state().scope === view.scope &&
      state().gesture === null &&
      !view.isBusy &&
      AsyncResult.isSuccess(registry.get(reads.entries))
    );
  }

  function begin(target: CalendarPointerTarget, hit: CalendarInteractionHit) {
    const view = snapshot();
    const panel = registry.get(timeEntryPanelAtom);

    if (!canBegin(view)) {
      return false;
    }

    if (panel.kind === "suggestion") {
      setStatus("Close the suggestion editor before dragging.");

      return false;
    }

    const source =
      view.timeEntries.find((entry) => entry.id === target.entryId) ?? null;

    const preview =
      view.draft?.phase === "selected" && view.draft.id === target.entryId
        ? view.draft
        : null;

    if (target.entryId !== undefined && !source && !preview) {
      return false;
    }

    const original =
      view.draft?.phase === "editing" && view.draft.id === source?.id
        ? view.draft
        : (preview ?? source ?? { startedAt: hit.floor, stoppedAt: hit.floor });

    const projections = registry.get(calendarProjectionsAtom);
    const first = projections.at(0);
    const last = projections.at(-1);

    if (!first || !last) {
      return false;
    }

    registry.update(interactionState, (previous): InteractionState => ({
      ...previous,
      status: "",
      gesture: {
        mode: target.mode,
        id: preview?.id ?? source?.id ?? TimeEntryId.make(generateUUID()),
        source,
        previewId: preview?.id ?? null,
        scope: view.scope,
        original,
        proposal: original,
        anchor: hit.instant,
        rangeStart: first.scale.startUtc,
        rangeEnd: last.scale.endUtc,
        isActive: false,
        hasHit: true,
      },
    }));

    return true;
  }

  function activate() {
    const current = state().gesture;

    if (!current || current.isActive) {
      return;
    }

    registry.update(interactionState, (previous): InteractionState => ({
      ...previous,
      gesture: { ...current, isActive: true },
    }));

    // A closed panel must wait until release to avoid changing week-column geometry.
    if (registry.get(timeEntryPanelAtom).kind !== "closed") {
      openUpdate(current);
    }
  }

  function propose(hit: CalendarInteractionHit | null) {
    const current = state().gesture;

    if (current?.isActive !== true) {
      return false;
    }

    const panel = registry.get(timeEntryPanelAtom);

    const isCompatible =
      panel.kind === "closed" ||
      (panel.kind === "update" &&
        (current.mode === "create" || panel.timeEntry.id === current.id)) ||
      (panel.kind === "create" &&
        (current.mode === "create" || current.previewId !== null));

    if (!isCompatible || !hasCurrentSource(current)) {
      cancel("The calendar changed. Start the drag again.");

      return false;
    }

    if (!hit) {
      if (current.hasHit) {
        registry.update(interactionState, (previous): InteractionState => ({
          ...previous,
          gesture: { ...current, hasHit: false },
        }));
      }

      setStatus(
        "Choose an available time in a recorded day column; release here to cancel."
      );

      return true;
    }

    const proposal = proposeCalendarInterval(current, hit);

    if (
      current.hasHit &&
      state().draft?.phase === "dragging" &&
      hasSameCalendarInterval(current.proposal, proposal)
    ) {
      return true;
    }

    if (current.previewId || current.source) {
      setInterval(current, proposal);
    }

    registry.update(interactionState, (previous): InteractionState => ({
      ...previous,
      gesture: { ...current, proposal, hasHit: true },
      draft: {
        ...proposal,
        id: current.id,
        scope: current.scope,
        source: current.source,
        phase: "dragging",
        readBaseline: snapshot().timeEntries,
      },
      status:
        current.mode === "create" || current.previewId
          ? "Release to choose time entry details. Escape cancels."
          : "Release to save. Escape cancels.",
    }));

    return true;
  }

  function clearDraft(status: string) {
    registry.update(interactionState, (previous): InteractionState => ({
      ...previous,
      gesture: null,
      draft: null,
      status,
    }));
  }

  async function save(current: CalendarGesture) {
    const { generation } = state();

    const submitted: CalendarInteractionDraft = {
      ...current.proposal,
      scope: current.scope,
      id: current.id,
      source: current.source,
      phase: "saving",
      readBaseline: snapshot().timeEntries,
    };

    registry.update(interactionState, (previous): InteractionState => ({
      ...previous,
      gesture: null,
      draft: submitted,
      status: "Saving time entry…",
    }));
    registry.set(timeEntryGestureWriteAtom, true);

    try {
      const exit = await submit({
        payload: {
          id: current.id,
          patch: changedValues(
            current.source ?? current.original,
            current.proposal
          ),
        },
      });

      if (state().generation !== generation) {
        return "abandoned";
      }

      if (Exit.isSuccess(exit)) {
        registry.set(timeEntryEditorActionAtom, {
          type: "updated",
          entry: exit.value,
        });
        registry.update(interactionState, (previous): InteractionState => ({
          ...previous,
          draft: {
            ...submitted,
            ...exit.value,
            source: exit.value,
            phase: "confirmed",
          },
          status: "Time entry saved.",
        }));

        return "saved";
      }
    } catch {
      if (state().generation !== generation) {
        return "abandoned";
      }
    } finally {
      registry.set(timeEntryGestureWriteAtom, false);
    }

    setInterval(current, current.original);
    clearDraft(
      "Couldn't confirm the save. Refreshing the calendar; check it before trying again."
    );

    return "failed";
  }

  async function release(
    hit: CalendarInteractionHit | null
  ): Promise<"saved" | "failed" | "abandoned" | undefined> {
    if (state().gesture?.isActive !== true) {
      cancel();

      return undefined;
    }

    propose(hit);
    const current = state().gesture;

    if (!current) {
      return undefined;
    }

    if (!current.hasHit || !hasCurrentSource(current)) {
      cancel("Drag cancelled; no change was sent.");

      return undefined;
    }

    if (current.previewId) {
      clearDraft("Selected times updated in the create time entry panel.");

      return undefined;
    }

    if (current.mode === "create") {
      const interval = encodeTimeEntryInterval(current.proposal);

      registry.set(timeEntryEditorActionAtom, {
        type: "open",
        panel: {
          kind: "create",
          previewId: current.id,
          selectionId: current.id,
          previewInterval: interval,
          day: DateTime.setZone(
            current.proposal.startedAt,
            readSelection(registry).focusedDay.zone
          ),
          initialValues: { ...interval, projectId: null, activityId: null },
        },
      });
      clearDraft("Selected times are ready in the create time entry panel.");

      return undefined;
    }

    openUpdate(current);

    if (hasSameCalendarInterval(current.original, current.proposal)) {
      clearDraft("Time entry unchanged.");

      return undefined;
    }

    return await save(current);
  }

  return {
    begin,
    activate,
    propose,
    release,
    cancel,
    mount(scope: string) {
      const generation = state().generation + 1;
      registry.set(interactionState, {
        generation,
        scope,
        gesture: null,
        draft: null,
        status: "",
      });

      const unsubscribe = registry.subscribe(viewAtom, () => {
        reconcile();
      });

      reconcile();

      return () => {
        unsubscribe();

        if (state().generation !== generation) {
          return;
        }

        cancel("Drag cancelled: calendar view changed.");
        registry.set(interactionState, {
          generation: generation + 1,
          scope: "",
          gesture: null,
          draft: null,
          status: "",
        });
      };
    },
  };

  function reconcile() {
    const result = registry.get(reads.entries);

    if (
      !AsyncResult.isSuccess(result) ||
      result.waiting ||
      registry.get(reads.pending) ||
      snapshot().draft?.phase === "confirmed" ||
      state().gesture?.isActive === true
    ) {
      return;
    }

    registry.set(timeEntryEditorActionAtom, {
      type: "refresh",
      entries: result.value,
    });
  }
}
