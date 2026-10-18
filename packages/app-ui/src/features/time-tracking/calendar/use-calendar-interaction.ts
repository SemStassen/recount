import { useAtom, useAtomValue } from "@effect/atom-react";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import { useToastManager } from "@recount/ui/toast";
import { DateTime, Exit } from "effect";
import { AsyncResult } from "effect/reactivity";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { MouseEvent, PointerEvent as ReactPointerEvent } from "react";

import {
  createTimeEntryMutation,
  deleteTimeEntryMutation,
  listTimeEntriesQuery,
  updateTimeEntryMutation,
} from "#atoms/time-tracking.ts";
import {
  useWorkspaceAtomRefresh,
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
import { changedValues } from "#lib/utils/changed-values.ts";

import {
  timeEntryPanelAtom,
  refreshTimeEntryPanel,
} from "../time-entry-editor/time-entry-panel-state.ts";
import {
  CALENDAR_TIME_STEP_MINUTES,
  hasSameCalendarInterval,
  proposeCalendarInterval,
} from "./calendar-interaction.ts";
import type {
  CalendarInteractionHit,
  CalendarInteractionIntent,
  CalendarInteractionInterval,
  CalendarInteractionMode,
} from "./calendar-interaction.ts";
import { trackCalendarPointer } from "./calendar-pointer-session.ts";
import type { CalendarPointerEvent } from "./calendar-pointer-session.ts";
import {
  calendarSelectionAtom,
  calendarWritePendingAtom,
} from "./calendar-state.ts";
import { createCalendarScale, getCalendarDays } from "./calendar-time-scale.ts";

export interface CalendarInteractionDraft extends CalendarInteractionInterval {
  readonly id: TimeEntryId;
  readonly scope: string;
  readonly source: CompletedTimeEntry | null;
  readonly phase: "dragging" | "selected" | "editing" | "saving" | "confirmed";
  readonly readBaseline: ReadonlyArray<CompletedTimeEntry>;
}

interface Gesture extends CalendarInteractionIntent {
  stopTracking: (() => void) | null;
  readonly previewId: TimeEntryId | null;
  readonly id: TimeEntryId;
  readonly source: CompletedTimeEntry | null;
  readonly scope: string;
  readonly pointerId: number;
  readonly initialX: number;
  readonly initialY: number;
  clientX: number;
  clientY: number;
  isActive: boolean;
  hit: CalendarInteractionHit | null;
  proposal: CalendarInteractionInterval;
}

function readAction(action = ""): CalendarInteractionMode | null {
  switch (action) {
    case "move":
    case "start":
    case "stop": {
      return action;
    }

    default: {
      return null;
    }
  }
}

function getPointerTarget(target: EventTarget | null, root: HTMLElement) {
  if (!(target instanceof Element)) {
    return null;
  }

  const recorded = target.closest("[data-calendar-day]");

  if (!recorded || !root.contains(recorded)) {
    return null;
  }

  const action = target.closest<HTMLElement>("[data-calendar-entry]");

  if (!action && target.closest("button, a, input, select, textarea")) {
    return null;
  }

  const mode = action ? readAction(action.dataset.calendarAction) : "create";

  return mode ? { mode, entryId: action?.dataset.calendarEntry } : null;
}

function getGestureSource(
  entryId: string | undefined,
  preview: CalendarInteractionDraft | null,
  entries: ReadonlyArray<CompletedTimeEntry>,
  hit: CalendarInteractionHit
) {
  const source =
    entryId === undefined
      ? null
      : entries.find((entry) => entry.id === entryId);

  if (entryId !== undefined && !source && !preview) {
    return null;
  }

  return {
    id: preview?.id ?? source?.id ?? TimeEntryId.make(generateUUID()),
    original: preview ??
      source ?? { startedAt: hit.floor, stoppedAt: hit.floor },
    source: source ?? null,
    previewId: preview?.id ?? null,
  };
}

function isDragPointer(event: ReactPointerEvent<HTMLElement>) {
  return event.button === 0 && event.isPrimary && event.pointerType !== "touch";
}

/** Only acknowledged server values may bridge the query's refresh handoff. */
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

  if (hasSettledRead && entries !== draft.readBaseline) {
    return null;
  }

  return draft;
}

/** One stable pointer owner for all recorded lanes. Drafts never modify query atoms. */
export function useCalendarInteraction() {
  const selection = useAtomValue(calendarSelectionAtom);
  const [panel, setPanel] = useAtom(timeEntryPanelAtom);
  const [isWritePending, setWritePending] = useAtom(calendarWritePendingAtom);
  const result = useWorkspaceAtomValue(listTimeEntriesQuery);
  const isCreating = useWorkspaceAtomValue(createTimeEntryMutation).waiting;
  const isUpdating = useWorkspaceAtomValue(updateTimeEntryMutation).waiting;
  const isDeleting = useWorkspaceAtomValue(deleteTimeEntryMutation).waiting;
  const timeEntries = result.pipe(AsyncResult.getOrElse(() => []));
  const refreshEntries = useWorkspaceAtomRefresh(listTimeEntriesQuery);

  const updateEntry = useWorkspaceAtomSet(updateTimeEntryMutation, {
    mode: "promiseExit",
  });

  const toast = useToastManager();
  const root = useRef<HTMLElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const animationFrame = useRef(0);
  const previousFrame = useRef(0);
  const suppressClick = useRef(false);
  const saving = useRef(false);
  const lifetime = useRef({ isActive: true });
  const [draft, setDraft] = useState<CalendarInteractionDraft | null>(null);
  const [announcement, setAnnouncement] = useState({ scope: "", message: "" });
  const scope = `${selection.focusedDay.epochMilliseconds}:${DateTime.zoneToString(selection.focusedDay.zone)}:${selection.view}`;
  const input = useRef({ scope, result, panel, timeEntries });

  // Animation callbacks must observe current reads/editor state, not the press render.
  useLayoutEffect(() => {
    input.current = { scope, result, panel, timeEntries };
  }, [scope, result, panel, timeEntries]);

  const projections = useMemo(
    () =>
      getCalendarDays(selection.focusedDay, selection.view).map((day) => ({
        day,
        scale: createCalendarScale(day, selection.view),
      })),
    [selection.focusedDay, selection.view]
  );

  const [first] = projections;
  const last = projections.at(-1);

  // The create panel owns this preview, so dismissal/replacement clears it immediately.
  const selectedInterval =
    panel.kind === "create"
      ? (panel.previewInterval ?? panel.initialValues)
      : null;

  const selectedDraft: CalendarInteractionDraft | null =
    panel.kind === "create" && panel.previewId && selectedInterval
      ? {
          id: panel.previewId,
          startedAt: DateTime.makeUnsafe(selectedInterval.startedAt),
          stoppedAt: DateTime.makeUnsafe(selectedInterval.stoppedAt),
          scope,
          source: null,
          phase: "selected",
          readBaseline: timeEntries,
        }
      : null;

  const updateDraftFromPanel: CalendarInteractionDraft | null =
    panel.kind === "update"
      ? {
          id: panel.timeEntry.id,
          startedAt: panel.previewInterval
            ? DateTime.makeUnsafe(panel.previewInterval.startedAt)
            : panel.timeEntry.startedAt,
          stoppedAt: panel.previewInterval
            ? DateTime.makeUnsafe(panel.previewInterval.stoppedAt)
            : panel.timeEntry.stoppedAt,
          scope,
          source: panel.timeEntry,
          phase: "editing",
          readBaseline: timeEntries,
        }
      : null;

  const visibleDraft =
    getVisibleDraft(
      draft,
      scope,
      timeEntries,
      AsyncResult.isSuccess(result) && !result.waiting
    ) ??
    selectedDraft ??
    updateDraftFromPanel;

  useEffect(() => {
    if (
      !AsyncResult.isSuccess(result) ||
      result.waiting ||
      isWritePending ||
      isUpdating ||
      visibleDraft?.phase === "confirmed" ||
      gesture.current?.isActive === true
    ) {
      return;
    }

    setPanel((previous) => refreshTimeEntryPanel(previous, result.value));
  }, [
    result,
    isWritePending,
    isUpdating,
    draft?.phase,
    visibleDraft?.phase,
    setPanel,
  ]);

  const isBusy =
    [isWritePending, isCreating, isUpdating, isDeleting].includes(true) ||
    visibleDraft?.phase === "confirmed";

  function setStatus(message: string) {
    setAnnouncement((previous) =>
      previous.scope === scope && previous.message === message
        ? previous
        : { scope, message }
    );
  }

  function readHit(
    clientX: number,
    clientY: number
  ): CalendarInteractionHit | null {
    const scroller = root.current?.querySelector<HTMLElement>(
      "[data-calendar-scroll]"
    );

    if (!root.current || !scroller) {
      return null;
    }

    const viewport = scroller.getBoundingClientRect();

    if (clientY < viewport.top || clientY > viewport.bottom) {
      return null;
    }

    for (const element of root.current.querySelectorAll<HTMLElement>(
      "[data-calendar-day]"
    )) {
      const rect = element.getBoundingClientRect();

      if (
        rect.width === 0 ||
        rect.height === 0 ||
        clientX < rect.left ||
        clientX >= rect.right
      ) {
        continue;
      }

      const projection = projections.find(
        ({ day }) =>
          String(day.epochMilliseconds) === element.dataset.calendarDay
      );

      if (!projection) {
        continue;
      }

      const top = Math.max(
        0,
        Math.min(100, ((clientY - rect.top) / rect.height) * 100)
      );

      const left = ((clientX - rect.left) / rect.width) * 100;
      const instant = projection.scale.getInstantAtPosition(top, left);

      const floor = projection.scale.getInstantAtPosition(
        top,
        left,
        CALENDAR_TIME_STEP_MINUTES,
        "floor"
      );

      const nearest = projection.scale.getInstantAtPosition(
        top,
        left,
        CALENDAR_TIME_STEP_MINUTES
      );

      if (!instant || !floor || !nearest) {
        return null;
      }

      return { instant, floor, nearest };
    }

    return null;
  }

  function releasePointer(current: Gesture) {
    if (root.current?.hasPointerCapture(current.pointerId) === true) {
      root.current.releasePointerCapture(current.pointerId);
    }
  }

  function cancel(message = "Drag cancelled") {
    const { current } = gesture;

    if (!current) {
      return;
    }

    gesture.current = null;
    current.stopTracking?.();
    cancelAnimationFrame(animationFrame.current);
    releasePointer(current);
    setDraft(null);

    if ((current.previewId || current.source) && current.isActive) {
      updatePreviewInterval(current, current.original);
    }

    if (current.isActive) {
      setStatus(message);
    }
  }

  function hasCurrentSource(current: Gesture) {
    const latest = input.current;

    if (
      current.scope !== latest.scope ||
      !AsyncResult.isSuccess(latest.result)
    ) {
      return false;
    }

    if (current.previewId) {
      return (
        latest.panel.kind === "create" &&
        latest.panel.previewId === current.previewId
      );
    }

    if (!current.source) {
      return true;
    }

    const source = latest.timeEntries.find((entry) => entry.id === current.id);

    return (
      source !== undefined && hasSameCalendarInterval(source, current.source)
    );
  }

  function updatePreviewInterval(
    current: Gesture,
    interval: CalendarInteractionInterval
  ) {
    setPanel((previous) => {
      const isCreateOwner =
        current.previewId !== null &&
        previous.kind === "create" &&
        previous.previewId === current.previewId;

      const isUpdateOwner =
        previous.kind === "update" && previous.timeEntry.id === current.id;

      if (!isCreateOwner && !isUpdateOwner) {
        return previous;
      }

      if (
        previous.previewInterval?.startedAt ===
          interval.startedAt.epochMilliseconds &&
        previous.previewInterval?.stoppedAt ===
          interval.stoppedAt.epochMilliseconds
      ) {
        return previous;
      }

      return {
        ...previous,
        previewInterval: {
          startedAt: interval.startedAt.epochMilliseconds,
          stoppedAt: interval.stoppedAt.epochMilliseconds,
        },
      };
    });
  }

  function updateDraft() {
    const { current } = gesture;

    if (!current || !current.isActive) {
      return;
    }

    const activePanel = input.current.panel;

    const isUpdatePanel =
      activePanel.kind === "update" &&
      (current.mode === "create" || activePanel.timeEntry.id === current.id);

    const isCreatePanel =
      activePanel.kind === "create" &&
      (current.mode === "create" || current.previewId !== null);

    if (
      !hasCurrentSource(current) ||
      !(activePanel.kind === "closed" || isUpdatePanel || isCreatePanel)
    ) {
      cancel("The calendar changed. Start the drag again.");

      return;
    }

    const hit = readHit(current.clientX, current.clientY);
    current.hit = hit;

    if (!hit) {
      setStatus(
        "Choose an available time in a recorded day column; release here to cancel."
      );

      return;
    }

    current.proposal = proposeCalendarInterval(current, hit);

    if (current.previewId || current.source) {
      updatePreviewInterval(current, current.proposal);
    }

    setDraft((previous) =>
      previous?.phase === "dragging" &&
      previous.id === current.id &&
      hasSameCalendarInterval(previous, current.proposal)
        ? previous
        : {
            ...current.proposal,
            scope: current.scope,
            id: current.id,
            source: current.source,
            phase: "dragging",
            readBaseline: timeEntries,
          }
    );
    setStatus(
      current.mode === "create" || current.previewId
        ? "Release to choose time entry details. Escape cancels."
        : "Release to save. Escape cancels."
    );
  }

  function tick(now: number) {
    const { current } = gesture;

    const scroller = root.current?.querySelector<HTMLElement>(
      "[data-calendar-scroll]"
    );

    if (!current || !current.isActive || !scroller) {
      return;
    }

    const rect = scroller.getBoundingClientRect();
    const elapsed = Math.min(32, now - previousFrame.current);
    previousFrame.current = now;

    if (readHit(current.clientX, current.clientY)) {
      const edge = 48;

      const speed =
        current.clientY > rect.bottom - edge
          ? Math.min(1, (current.clientY - rect.bottom + edge) / edge)
          : -Math.min(1, Math.max(0, rect.top + edge - current.clientY) / edge);

      scroller.scrollTop += speed * elapsed * 0.35;
    }

    updateDraft();

    if (gesture.current) {
      animationFrame.current = requestAnimationFrame(tick);
    }
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (!isDragPointer(event)) {
      return;
    }

    // A new physical press must never inherit suppression from a cancelled drag.
    suppressClick.current = false;

    if (gesture.current || saving.current || isBusy || !first || !last) {
      return;
    }

    if (!AsyncResult.isSuccess(result)) {
      return;
    }

    const target = getPointerTarget(event.target, event.currentTarget);

    if (!target) {
      return;
    }

    const preview = selectedDraft?.id === target.entryId ? selectedDraft : null;

    if (panel.kind === "suggestion") {
      setStatus("Close the suggestion editor before dragging.");

      return;
    }

    const hit = readHit(event.clientX, event.clientY);

    if (!hit) {
      return;
    }

    const { mode } = target;

    const source = getGestureSource(target.entryId, preview, timeEntries, hit);

    if (!source) {
      return;
    }

    setStatus("");

    const current: Gesture = {
      stopTracking: null,
      mode,
      ...source,
      original:
        updateDraftFromPanel?.id === source.id
          ? updateDraftFromPanel
          : source.original,
      anchor: hit.instant,
      rangeStart: first.scale.startUtc,
      rangeEnd: last.scale.endUtc,
      scope,
      pointerId: event.pointerId,
      initialX: event.clientX,
      initialY: event.clientY,
      clientX: event.clientX,
      clientY: event.clientY,
      hit,
      proposal:
        updateDraftFromPanel?.id === source.id
          ? updateDraftFromPanel
          : source.original,
      isActive: false,
    };

    gesture.current = current;
    current.stopTracking = trackCalendarPointer(window, current.pointerId, {
      move: onPointerMove,
      release: onPointerUp,
      cancel: () => {
        cancel("Drag cancelled: browser pointer cancellation.");
      },
    });
  }

  function activateGesture(current: Gesture, timeStamp: number) {
    current.isActive = true;
    suppressClick.current = true;
    previousFrame.current = timeStamp;
    const sourceEntry = current.source;

    // Opening a closed editor changes week-column geometry under the pointer.
    if (sourceEntry && input.current.panel.kind !== "closed") {
      setPanel((previous) =>
        previous.kind === "update" && previous.timeEntry.id === current.id
          ? previous
          : {
              kind: "update",
              timeEntry: sourceEntry,
              zone: selection.focusedDay.zone,
            }
      );
      input.current = {
        ...input.current,
        panel: {
          kind: "update",
          timeEntry: sourceEntry,
          zone: selection.focusedDay.zone,
        },
      };
    }
  }

  function hasDragDistance(current: Gesture, event: CalendarPointerEvent) {
    return (
      Math.hypot(
        event.clientX - current.initialX,
        event.clientY - current.initialY
      ) >= 5
    );
  }

  function onPointerMove(event: CalendarPointerEvent) {
    const { current } = gesture;

    if (!current || current.pointerId !== event.pointerId) {
      return;
    }

    current.clientX = event.clientX;
    current.clientY = event.clientY;

    if (!current.isActive && hasDragDistance(current, event)) {
      activateGesture(current, event.timeStamp);
      root.current?.setPointerCapture(event.pointerId);
      updateDraft();

      if (gesture.current) {
        animationFrame.current = requestAnimationFrame(tick);
      }
    }

    if (current.isActive) {
      event.preventDefault();
    }
  }

  function failSave() {
    setDraft(null);
    setStatus(
      "Couldn't confirm the save. Refreshing the calendar; check it before trying again."
    );
    toast.add({
      type: "error",
      title: "Couldn't save time entry",
      description: "Check the refreshed calendar before trying again.",
    });
    refreshEntries();
  }

  async function persist(current: Gesture) {
    const owner = lifetime.current;

    const submitted: CalendarInteractionDraft = {
      ...current.proposal,
      scope: current.scope,
      id: current.id,
      source: current.source,
      phase: "saving",
      readBaseline: timeEntries,
    };

    saving.current = true;
    setDraft(submitted);
    setWritePending(true);
    setStatus("Saving time entry…");

    try {
      const exit = await updateEntry({
        payload: {
          id: current.id,
          patch: changedValues(
            current.source ?? current.original,
            current.proposal
          ),
        },
      });

      if (!owner.isActive) {
        return;
      }

      if (Exit.isSuccess(exit)) {
        const timeEntry = exit.value;
        setPanel((previous) =>
          previous.kind === "update" && previous.timeEntry.id === current.id
            ? { ...previous, timeEntry }
            : previous
        );
        setDraft({
          ...submitted,
          ...exit.value,
          source: exit.value,
          phase: "confirmed",
        });
        setStatus("Time entry saved.");
      } else {
        updatePreviewInterval(current, current.original);
        failSave();
      }
    } catch {
      if (owner.isActive) {
        updatePreviewInterval(current, current.original);
        failSave();
      }
    } finally {
      saving.current = false;
      setWritePending(false);
    }
  }

  function onPointerUp(event: CalendarPointerEvent) {
    const { current } = gesture;

    if (!current || current.pointerId !== event.pointerId) {
      return;
    }

    if (!current.isActive) {
      if (!hasDragDistance(current, event)) {
        gesture.current = null;

        return;
      }

      // A quick drag may coalesce away every move before pointer-up.
      activateGesture(current, event.timeStamp);
    }

    current.clientX = event.clientX;
    current.clientY = event.clientY;
    updateDraft();

    if (!gesture.current) {
      return;
    }

    if (!current.hit || !hasCurrentSource(current)) {
      cancel("Drag cancelled; no change was sent.");

      return;
    }

    gesture.current = null;
    current.stopTracking?.();
    cancelAnimationFrame(animationFrame.current);
    releasePointer(current);

    if (current.previewId) {
      setDraft(null);
      setStatus("Selected times updated in the create time entry panel.");

      return;
    }

    if (current.mode === "create") {
      setDraft(null);
      setPanel({
        kind: "create",
        previewId: current.id,
        selectionId: current.id,
        previewInterval: {
          startedAt: current.proposal.startedAt.epochMilliseconds,
          stoppedAt: current.proposal.stoppedAt.epochMilliseconds,
        },
        day: DateTime.setZone(
          current.proposal.startedAt,
          selection.focusedDay.zone
        ),
        initialValues: {
          startedAt: current.proposal.startedAt.epochMilliseconds,
          stoppedAt: current.proposal.stoppedAt.epochMilliseconds,
          projectId: null,
          activityId: null,
        },
      });
      setStatus("Selected times are ready in the create time entry panel.");

      return;
    }

    if (current.source) {
      const sourceEntry = current.source;
      setPanel((previous) =>
        previous.kind === "update" && previous.timeEntry.id === current.id
          ? previous
          : {
              kind: "update",
              timeEntry: sourceEntry,
              zone: selection.focusedDay.zone,
              previewInterval: {
                startedAt: current.proposal.startedAt.epochMilliseconds,
                stoppedAt: current.proposal.stoppedAt.epochMilliseconds,
              },
            }
      );
    }

    if (hasSameCalendarInterval(current.original, current.proposal)) {
      setDraft(null);
      setStatus("Time entry unchanged.");

      return;
    }

    void persist(current);
  }

  function onClickCapture(event: MouseEvent<HTMLElement>) {
    if (suppressClick.current && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick.current = false;
    }
  }

  const cancelFromEffect = useEffectEvent(cancel);
  useEffect(() => {
    const owner = { isActive: true };
    lifetime.current = owner;

    return () => {
      owner.isActive = false;
      cancelFromEffect("Drag cancelled: calendar view changed.");
      cancelAnimationFrame(animationFrame.current);
    };
  }, [scope]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && gesture.current) {
        event.preventDefault();
        cancelFromEffect("Drag cancelled: Escape pressed.");
      }
    }

    function onBlur() {
      cancelFromEffect("Drag cancelled: window lost focus.");
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", onBlur);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  let status = announcement.scope === scope ? announcement.message : "";

  if (visibleDraft?.phase === "confirmed" && AsyncResult.isFailure(result)) {
    status =
      "Saved, but the calendar could not refresh. Reload before making another drag edit.";
  }

  return {
    draft: visibleDraft,
    isBusy,
    status,
    timeEntries,
    rootProps: {
      ref: root,
      onPointerDown,
      onClickCapture,
    },
  };
}

export type CalendarInteraction = ReturnType<typeof useCalendarInteraction>;
