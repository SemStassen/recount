import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { DateTime } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect, it } from "vite-plus/test";

import {
  timeEntryEditorActionAtom,
  timeEntryPanelAtom,
} from "./time-entry-editor-state.ts";
import type { TimeEntryPanelState } from "./time-entry-editor-state.ts";

function refreshTimeEntryPanel(
  panel: TimeEntryPanelState,
  entries: ReadonlyArray<CompletedTimeEntry>
) {
  const registry = AtomRegistry.make();

  try {
    registry.set(timeEntryEditorActionAtom, { type: "open", panel });
    registry.set(timeEntryEditorActionAtom, { type: "refresh", entries });

    return registry.get(timeEntryPanelAtom);
  } finally {
    registry.dispose();
  }
}

const entry = CompletedTimeEntry.make({
  id: TimeEntryId.make("00000000-0000-7000-8000-000000000001"),
  workspaceMemberId: WorkspaceMemberId.make(
    "00000000-0000-7000-8000-000000000002"
  ),
  startedAt: DateTime.makeUnsafe("2026-10-16T08:00:00Z"),
  stoppedAt: DateTime.makeUnsafe("2026-10-16T09:00:00Z"),
  projectId: null,
  activityId: null,
});

const latest = CompletedTimeEntry.make({
  ...entry,
  startedAt: DateTime.makeUnsafe("2026-10-17T10:00:00Z"),
  stoppedAt: DateTime.makeUnsafe("2026-10-17T11:00:00Z"),
});

const interval = (value: CompletedTimeEntry) => ({
  startedAt: value.startedAt.epochMilliseconds,
  stoppedAt: value.stoppedAt.epochMilliseconds,
});

const panel: TimeEntryPanelState = {
  kind: "update",
  timeEntry: entry,
  zone: DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam"),
};

describe("time entry editor query refresh", () => {
  it.each([undefined, interval(entry)])(
    "rebases unchanged times after a refresh: %j",
    (previewInterval) => {
      const current: TimeEntryPanelState = previewInterval
        ? { ...panel, previewInterval }
        : panel;

      expect(refreshTimeEntryPanel(current, [latest])).toStrictEqual({
        ...panel,
        timeEntry: latest,
        previewInterval: interval(latest),
      });
    }
  );

  it("retains explicit local edits while advancing the sparse-patch baseline", () => {
    const previewInterval = {
      startedAt: entry.startedAt.epochMilliseconds + 900_000,
      stoppedAt: entry.stoppedAt.epochMilliseconds + 900_000,
    };

    expect(
      refreshTimeEntryPanel({ ...panel, previewInterval }, [latest])
    ).toStrictEqual({ ...panel, timeEntry: latest, previewInterval });
  });

  it("dismisses the editing preview when its source was deleted", () => {
    expect(refreshTimeEntryPanel(panel, [])).toStrictEqual({ kind: "closed" });
  });

  it("does not replace creation or an unchanged baseline", () => {
    const create: TimeEntryPanelState = {
      kind: "create",
      day: DateTime.setZone(entry.startedAt, panel.zone),
    };

    expect(refreshTimeEntryPanel(create, [])).toBe(create);
    expect(refreshTimeEntryPanel(panel, [entry])).toBe(panel);
  });
});
