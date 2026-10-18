import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { DateTime, Deferred, Effect, Exit } from "effect";
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity";
import { describe, expect, it, vi } from "vite-plus/test";

import { createCalendarInteractionModel } from "../../src/features/time-tracking/calendar/calendar-interaction-state.ts";
import { calendarSelectionAtom } from "../../src/features/time-tracking/calendar/calendar-state.ts";
import {
  timeEntryEditorActionAtom,
  timeEntryPanelAtom,
  timeEntryGestureWriteAtom,
} from "../../src/features/time-tracking/time-entry-editor/time-entry-editor-state.ts";

const utc = DateTime.makeUnsafe;

const zone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const entry = CompletedTimeEntry.make({
  id: TimeEntryId.make("00000000-0000-7000-8000-000000000002"),
  workspaceMemberId: WorkspaceMemberId.make(
    "00000000-0000-7000-8000-000000000003"
  ),
  startedAt: utc("2026-10-16T08:00:00Z"),
  stoppedAt: utc("2026-10-16T09:00:00Z"),
  projectId: null,
  activityId: null,
});

const hit = (iso: string) => ({
  instant: utc(iso),
  floor: utc(iso),
  nearest: utc(iso),
});

const encoded = (start: string, stop: string) => ({
  startedAt: utc(start).epochMilliseconds,
  stoppedAt: utc(stop).epochMilliseconds,
});

type Submit = Parameters<
  ReturnType<typeof createCalendarInteractionModel>["bind"]
>[1];

function setup(
  submit: Submit = async ({ payload }) =>
    await Effect.runPromise(
      Effect.succeed(
        Exit.succeed(CompletedTimeEntry.make({ ...entry, ...payload.patch }))
      )
    )
) {
  const entries = Atom.make<
    AsyncResult.AsyncResult<ReadonlyArray<CompletedTimeEntry>, unknown>
  >(AsyncResult.success([entry]));

  const model = createCalendarInteractionModel({
    entries,
    pending: timeEntryGestureWriteAtom,
  });

  const registry = AtomRegistry.make();
  registry.set(calendarSelectionAtom, {
    focusedDay: DateTime.setZone(utc("2026-10-16T00:00:00Z"), zone),
    view: "week",
  });
  const save = vi.fn<Submit>(submit);
  const actions = model.bind(registry, save);
  const view = () => registry.get(model.view);
  const unmount = actions.mount(view().scope);

  return {
    registry,
    entries,
    save,
    actions,
    view,
    unmount,
    dispose: () => {
      unmount();
      registry.dispose();
    },
  };
}

async function select(
  context: ReturnType<typeof setup>,
  start: string,
  stop: string
) {
  expect(context.actions.begin({ mode: "create" }, hit(start))).toBe(true);
  context.actions.activate();
  await context.actions.release(hit(stop));
}

describe("calendar editing through atom transitions", () => {
  it("replaces an update panel with creation and ignores stale callbacks after another selection", async () => {
    const c = setup();

    try {
      c.registry.set(timeEntryEditorActionAtom, {
        type: "open",
        panel: { kind: "update", timeEntry: entry, zone },
      });
      await select(c, "2026-10-16T01:00:00Z", "2026-10-16T02:00:00Z");
      const oldOwner = c.registry.get(timeEntryPanelAtom);
      await select(c, "2026-10-17T03:00:00Z", "2026-10-17T04:00:00Z");
      c.registry.set(timeEntryEditorActionAtom, {
        type: "interval",
        owner: oldOwner,
        interval: encoded("2026-10-16T05:00:00Z", "2026-10-16T06:00:00Z"),
      });
      c.registry.set(timeEntryEditorActionAtom, {
        type: "created",
        owner: oldOwner,
      });
      expect(c.registry.get(timeEntryPanelAtom)).toMatchObject({
        kind: "create",
        previewInterval: encoded(
          "2026-10-17T03:00:00Z",
          "2026-10-17T04:00:00Z"
        ),
      });
      expect(c.view().draft?.phase).toBe("selected");
      expect(c.save).not.toHaveBeenCalled();
    } finally {
      c.dispose();
    }
  });

  it("moves and flips a selected preview across days without persisting", async () => {
    const c = setup();

    try {
      await select(c, "2026-10-16T01:00:00Z", "2026-10-16T02:00:00Z");
      const id = c.view().draft?.id;
      expect(
        c.actions.begin(
          { mode: "move", entryId: id },
          hit("2026-10-16T01:30:00Z")
        )
      ).toBe(true);
      c.actions.activate();
      await c.actions.release(hit("2026-10-17T02:30:00Z"));
      expect(c.registry.get(timeEntryPanelAtom)).toMatchObject({
        previewInterval: encoded(
          "2026-10-17T02:00:00Z",
          "2026-10-17T03:00:00Z"
        ),
      });
      c.actions.begin(
        { mode: "start", entryId: id },
        hit("2026-10-17T02:00:00Z")
      );
      c.actions.activate();
      await c.actions.release(hit("2026-10-18T04:00:00Z"));
      expect(c.registry.get(timeEntryPanelAtom)).toMatchObject({
        previewInterval: encoded(
          "2026-10-17T03:00:00Z",
          "2026-10-18T04:00:00Z"
        ),
      });
      expect(c.save).not.toHaveBeenCalled();
    } finally {
      c.dispose();
    }
  });

  it("opens a closed update panel only at release and sends one sparse time patch", async () => {
    const c = setup();

    try {
      c.actions.begin(
        { mode: "move", entryId: entry.id },
        hit("2026-10-16T08:30:00Z")
      );
      c.actions.activate();
      c.actions.propose(hit("2026-10-17T09:30:00Z"));
      expect(c.registry.get(timeEntryPanelAtom).kind).toBe("closed");
      const pending = c.actions.release(hit("2026-10-17T09:30:00Z"));
      expect(c.registry.get(timeEntryGestureWriteAtom)).toBe(true);
      await expect(pending).resolves.toBe("saved");
      expect(c.save).toHaveBeenCalledExactlyOnceWith({
        payload: {
          id: entry.id,
          patch: {
            startedAt: utc("2026-10-17T09:00:00Z"),
            stoppedAt: utc("2026-10-17T10:00:00Z"),
          },
        },
      });
      expect(c.registry.get(timeEntryPanelAtom)).toMatchObject({
        kind: "update",
        previewInterval: encoded(
          "2026-10-17T09:00:00Z",
          "2026-10-17T10:00:00Z"
        ),
      });
      expect(c.view().draft?.phase).toBe("confirmed");
      expect(c.registry.get(c.entries)).toMatchObject({ value: [entry] });
    } finally {
      c.dispose();
    }
  });

  it("restores the editable interval on cancellation or invalid drop", async () => {
    const c = setup();

    try {
      c.registry.set(timeEntryEditorActionAtom, {
        type: "open",
        panel: {
          kind: "update",
          timeEntry: entry,
          zone,
          previewInterval: encoded(
            "2026-10-16T10:00:00Z",
            "2026-10-16T11:00:00Z"
          ),
        },
      });
      c.actions.begin(
        { mode: "move", entryId: entry.id },
        hit("2026-10-16T10:30:00Z")
      );
      c.actions.activate();
      c.actions.propose(hit("2026-10-16T12:30:00Z"));
      c.actions.cancel("Escape");
      expect(c.registry.get(timeEntryPanelAtom)).toMatchObject({
        previewInterval: encoded(
          "2026-10-16T10:00:00Z",
          "2026-10-16T11:00:00Z"
        ),
      });
      c.actions.begin(
        { mode: "stop", entryId: entry.id },
        hit("2026-10-16T11:00:00Z")
      );
      c.actions.activate();
      c.actions.propose(hit("2026-10-17T12:00:00Z"));
      await c.actions.release(null);
      expect(c.registry.get(timeEntryPanelAtom)).toMatchObject({
        previewInterval: encoded(
          "2026-10-16T10:00:00Z",
          "2026-10-16T11:00:00Z"
        ),
      });
      expect(c.save).not.toHaveBeenCalled();
    } finally {
      c.dispose();
    }
  });

  it("restores the editor and releases the write gate when a save fails", async () => {
    const c = setup(
      async () => await Effect.runPromise(Effect.succeed(Exit.fail("offline")))
    );

    try {
      c.actions.begin(
        { mode: "stop", entryId: entry.id },
        hit("2026-10-16T09:00:00Z")
      );
      c.actions.activate();
      await expect(
        c.actions.release(hit("2026-10-16T10:00:00Z"))
      ).resolves.toBe("failed");
      expect(c.registry.get(timeEntryPanelAtom)).toMatchObject({
        previewInterval: encoded(
          "2026-10-16T08:00:00Z",
          "2026-10-16T09:00:00Z"
        ),
      });
      expect(c.registry.get(timeEntryGestureWriteAtom)).toBe(false);
      expect(c.view().status).toContain("Couldn't confirm the save");
    } finally {
      c.dispose();
    }
  });

  it("ignores late responses after leaving a scope while retaining the pending write gate", async () => {
    const deferred =
      Deferred.makeUnsafe<Exit.Exit<CompletedTimeEntry, unknown>>();

    const c = setup(
      async () => await Effect.runPromise(Deferred.await(deferred))
    );

    try {
      c.actions.begin(
        { mode: "move", entryId: entry.id },
        hit("2026-10-16T08:30:00Z")
      );
      c.actions.activate();
      const pending = c.actions.release(hit("2026-10-16T09:30:00Z"));
      c.unmount();
      c.registry.set(timeEntryEditorActionAtom, { type: "close" });
      expect(c.registry.get(timeEntryGestureWriteAtom)).toBe(true);
      Deferred.doneUnsafe(deferred, Effect.succeed(Exit.succeed(entry)));
      await expect(pending).resolves.toBe("abandoned");
      expect(c.registry.get(timeEntryPanelAtom).kind).toBe("closed");
      expect(c.view().draft).toBeNull();
      expect(c.registry.get(timeEntryGestureWriteAtom)).toBe(false);
    } finally {
      c.dispose();
    }
  });

  it("retires the acknowledged overlay when the authoritative read catches up", async () => {
    const c = setup();

    try {
      c.actions.begin(
        { mode: "move", entryId: entry.id },
        hit("2026-10-16T08:30:00Z")
      );
      c.actions.activate();
      await c.actions.release(hit("2026-10-16T09:30:00Z"));
      expect(c.view().isBusy).toBe(true);
      c.registry.set(
        c.entries,
        AsyncResult.success([
          CompletedTimeEntry.make({
            ...entry,
            startedAt: utc("2026-10-16T09:00:00Z"),
            stoppedAt: utc("2026-10-16T10:00:00Z"),
          }),
        ])
      );
      expect(c.view().isBusy).toBe(false);
      expect(c.view().draft?.phase).toBe("editing");
    } finally {
      c.dispose();
    }
  });

  it("cancels instead of overwriting a source changed during the gesture", async () => {
    const c = setup();

    try {
      c.registry.set(timeEntryEditorActionAtom, {
        type: "open",
        panel: { kind: "update", timeEntry: entry, zone },
      });
      c.actions.begin(
        { mode: "move", entryId: entry.id },
        hit("2026-10-16T08:30:00Z")
      );
      c.actions.activate();
      c.actions.propose(hit("2026-10-16T09:30:00Z"));
      c.registry.set(
        c.entries,
        AsyncResult.success([
          CompletedTimeEntry.make({
            ...entry,
            stoppedAt: utc("2026-10-16T11:00:00Z"),
          }),
        ])
      );
      await c.actions.release(hit("2026-10-16T10:30:00Z"));
      expect(c.save).not.toHaveBeenCalled();
      expect(c.view().status).toContain("calendar changed");
      expect(c.registry.get(timeEntryPanelAtom)).toMatchObject({
        kind: "update",
        timeEntry: { stoppedAt: utc("2026-10-16T11:00:00Z") },
        previewInterval: encoded(
          "2026-10-16T08:00:00Z",
          "2026-10-16T11:00:00Z"
        ),
      });
    } finally {
      c.dispose();
    }
  });
});
