import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import type { TimeEntryId } from "@recount/kernel";
import type { DateTime } from "effect";
import { Atom } from "effect/reactivity";

import type { WorkSuggestion } from "#host/work-suggestions.ts";

import { encodeTimeEntryInterval } from "./time-entry-editor-interval.ts";
import type { TimeEntryEditorInterval } from "./time-entry-editor-interval.ts";
import type { timeEntryFieldsSchema } from "./time-entry-form-fields.tsx";

export type TimeEntryPanelState =
  | { readonly kind: "closed" }
  | {
      readonly kind: "create";
      readonly day: DateTime.Zoned;
      readonly initialValues?: typeof timeEntryFieldsSchema.Encoded;
      readonly previewId?: TimeEntryId | null;
      readonly selectionId?: TimeEntryId;
      readonly previewInterval?: TimeEntryEditorInterval;
    }
  | {
      readonly kind: "update";
      readonly timeEntry: CompletedTimeEntry;
      readonly zone: DateTime.TimeZone;
      readonly previewInterval?: TimeEntryEditorInterval;
    }
  | {
      readonly kind: "suggestion";
      readonly suggestion: WorkSuggestion;
      readonly zone: DateTime.TimeZone;
    };

const panelState = Atom.make<TimeEntryPanelState>({ kind: "closed" }).pipe(
  Atom.keepAlive
);

export const timeEntryPanelAtom = Atom.make((get) => get(panelState));

export type TimeEntryEditorAction =
  | { readonly type: "open"; readonly panel: TimeEntryPanelState }
  | { readonly type: "close"; readonly owner?: TimeEntryPanelState }
  | {
      readonly type: "interval";
      readonly owner: TimeEntryPanelState;
      readonly interval: TimeEntryEditorInterval;
    }
  | { readonly type: "created"; readonly owner: TimeEntryPanelState }
  | { readonly type: "updated"; readonly entry: CompletedTimeEntry }
  | {
      readonly type: "refresh";
      readonly entries: ReadonlyArray<CompletedTimeEntry>;
    };

function ownsPanel(current: TimeEntryPanelState, owner: TimeEntryPanelState) {
  if (current.kind === "update" && owner.kind === "update") {
    return current.timeEntry.id === owner.timeEntry.id;
  }

  return (
    current.kind === "create" &&
    owner.kind === "create" &&
    current.selectionId === owner.selectionId &&
    current.initialValues === owner.initialValues &&
    current.day === owner.day
  );
}

function transitionPanel(
  current: TimeEntryPanelState,
  action: TimeEntryEditorAction
): TimeEntryPanelState {
  switch (action.type) {
    case "open": {
      return action.panel;
    }

    case "close": {
      return action.owner === undefined || current === action.owner
        ? { kind: "closed" }
        : current;
    }

    case "refresh": {
      return refreshTimeEntryPanel(current, action.entries);
    }

    case "created": {
      return current.kind === "create" && ownsPanel(current, action.owner)
        ? { ...current, previewId: null }
        : current;
    }

    case "updated": {
      return current.kind === "update" &&
        current.timeEntry.id === action.entry.id
        ? {
            ...current,
            timeEntry: action.entry,
            previewInterval: encodeTimeEntryInterval(action.entry),
          }
        : current;
    }

    case "interval": {
      return applyInterval(current, action.owner, action.interval);
    }

    default: {
      return current;
    }
  }
}

function applyInterval(
  current: TimeEntryPanelState,
  owner: TimeEntryPanelState,
  interval: TimeEntryEditorInterval
): TimeEntryPanelState {
  if (
    !ownsPanel(current, owner) ||
    (current.kind !== "create" && current.kind !== "update") ||
    (current.kind === "create" && !current.previewId)
  ) {
    return current;
  }

  if (
    current.previewInterval?.startedAt === interval.startedAt &&
    current.previewInterval?.stoppedAt === interval.stoppedAt
  ) {
    return current;
  }

  return { ...current, previewInterval: interval };
}

/** The only writer of panel identity, editable times, and acknowledgment baselines. */
export const timeEntryEditorActionAtom = Atom.writable(
  (get) => get(panelState),
  (ctx, action: TimeEntryEditorAction) => {
    ctx.set(panelState, transitionPanel(ctx.get(panelState), action));
  }
);

/** Refresh the editing baseline without discarding an explicitly edited interval. */
function refreshTimeEntryPanel(
  panel: TimeEntryPanelState,
  entries: ReadonlyArray<CompletedTimeEntry>
): TimeEntryPanelState {
  if (panel.kind !== "update") {
    return panel;
  }

  const latest = entries.find((entry) => entry.id === panel.timeEntry.id);

  if (!latest) {
    return { kind: "closed" };
  }

  if (latest === panel.timeEntry) {
    return panel;
  }

  const interval = panel.previewInterval;

  const hasLocalTimes =
    interval !== undefined &&
    (interval.startedAt !== panel.timeEntry.startedAt.epochMilliseconds ||
      interval.stoppedAt !== panel.timeEntry.stoppedAt.epochMilliseconds);

  return {
    ...panel,
    timeEntry: latest,
    previewInterval: hasLocalTimes ? interval : encodeTimeEntryInterval(latest),
  };
}

/** Only the editor owner decides whether a selected/editing preview exists. */
export const timeEntryEditorPreviewAtom = Atom.make((get) => {
  const panel = get(timeEntryPanelAtom);

  if (panel.kind === "create") {
    const interval = panel.previewInterval ?? panel.initialValues;

    return panel.previewId && interval
      ? {
          id: panel.previewId,
          interval,
          source: null,
          phase: "selected" as const,
        }
      : null;
  }

  if (panel.kind === "update") {
    return {
      id: panel.timeEntry.id,
      source: panel.timeEntry,
      phase: "editing" as const,
      interval:
        panel.previewInterval ?? encodeTimeEntryInterval(panel.timeEntry),
    };
  }

  return null;
});

/** Pending gesture writes outlive the mounted editor until the response settles. */
export const timeEntryGestureWriteAtom = Atom.make(false).pipe(Atom.keepAlive);
