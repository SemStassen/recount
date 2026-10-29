// @vitest-environment happy-dom
/* oxlint-disable vitest/prefer-import-in-mock -- These mocks deliberately replace UI and runtime adapters with smaller test implementations. */
import { RegistryContext } from "@effect/atom-react";
import { WorkspaceCommand } from "@recount/domain/sync";
import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { ProjectId, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { DateTime, Deferred, Effect, Exit } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { calendarSelectionAtom } from "../../../src/features/time-tracking/calendar/calendar-state.ts";
import {
  calendarDayProps,
  calendarEntryProps,
  calendarScrollProps,
} from "../../../src/features/time-tracking/calendar/interaction/calendar-dom.ts";
import { useCalendarInteraction } from "../../../src/features/time-tracking/calendar/interaction/use-calendar-interaction.ts";
import { useTimeEntryEditor } from "../../../src/features/time-tracking/time-entry-editor/use-time-entry-editor.ts";
import type { TimeEntryEditor } from "../../../src/features/time-tracking/time-entry-editor/use-time-entry-editor.ts";
import type { TimeEntryPreview } from "../../../src/features/time-tracking/time-entry-interval.ts";

// Use TanStack's real form store without the styled field-control extensions.
vi.mock("#components/app-form.tsx", async () => {
  const { useForm } = await import("@tanstack/react-form");

  return { useAppForm: useForm };
});

type EditableFields = Pick<
  CompletedTimeEntry,
  "startedAt" | "stoppedAt" | "projectId" | "activityId"
>;

const mutations = vi.hoisted(() => ({
  create:
    vi.fn<
      (
        payload: EditableFields
      ) => Promise<Exit.Exit<CompletedTimeEntry, string>>
    >(),
  update:
    vi.fn<
      (payload: {
        id: TimeEntryId;
        patch: Partial<EditableFields>;
      }) => Promise<Exit.Exit<CompletedTimeEntry, string>>
    >(),
  delete:
    vi.fn<(payload: { id: TimeEntryId }) => Promise<Exit.Exit<null, string>>>(),
  toast:
    vi.fn<
      (input: { type: "error"; title: string; description: string }) => void
    >(),
}));

vi.mock("#hooks/use-push-command.ts", () => ({
  usePushCommand: () => async (command: WorkspaceCommand) => {
    if (
      WorkspaceCommand.guards["time-tracking/CreateCompletedTimeEntry"](command)
    ) {
      const { startedAt, stoppedAt, projectId, activityId } = command;

      return await mutations.create({
        startedAt,
        stoppedAt,
        projectId,
        activityId,
      });
    }

    if (
      WorkspaceCommand.guards["time-tracking/UpdateCompletedTimeEntry"](command)
    ) {
      return await mutations.update({ id: command.id, patch: command.patch });
    }

    if (WorkspaceCommand.guards["time-tracking/DeleteTimeEntry"](command)) {
      return await mutations.delete({ id: command.id });
    }

    throw new Error(`The editor does not push ${command._tag}`);
  },
}));

vi.mock("@recount/ui/toast", () => ({
  useToastManager: () => ({ add: mutations.toast }),
}));

vi.mock("#runtime/runtime.ts", async () => {
  const effect = await import("effect");

  return {
    appRuntime: { runPromise: effect.Effect.runPromise },
    track: vi.fn<() => void>(),
  };
});

const chosenProjectId = ProjectId.make("00000000-0000-7000-8000-000000000101");

const suggestedProjectId = ProjectId.make(
  "00000000-0000-7000-8000-000000000102"
);

const utc = DateTime.makeUnsafe;

const zone = DateTime.zoneMakeNamedUnsafe("UTC");

const day = DateTime.setZone(utc("2026-10-16T00:00:00Z"), zone);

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

const interval = (start: string, stop: string) => ({
  startedAt: utc(start),
  stoppedAt: utc(stop),
});

const encoded = (start: string, stop: string) => ({
  startedAt: utc(start).epochMilliseconds,
  stoppedAt: utc(stop).epochMilliseconds,
});

interface Rendered {
  readonly editor: TimeEntryEditor;
  readonly draft: TimeEntryPreview | null;
}

interface HarnessProps {
  readonly entries: ReadonlyArray<CompletedTimeEntry>;
  readonly onRender: (rendered: Rendered) => void;
}

function Harness({ entries, onRender }: HarnessProps) {
  const editor = useTimeEntryEditor();

  const interaction = useCalendarInteraction({
    timeEntries: entries,
    editor,
    weekStartsOn: "monday",
  });

  useLayoutEffect(() => {
    onRender({ editor, draft: interaction.draft });
  });

  return (
    <section {...interaction.rootProps}>
      <div {...calendarScrollProps}>
        <div {...calendarDayProps(day)}>
          <button
            type="button"
            {...calendarEntryProps(interaction.draft?.id ?? entry.id, "move")}
          >
            Entry
          </button>
        </div>
      </div>
    </section>
  );
}

const disposals: Array<() => void> = [];

function setup() {
  const registry = AtomRegistry.make();
  registry.set(calendarSelectionAtom, { focusedDay: day });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  let rendered: Rendered | undefined;

  const handleRender = (next: Rendered) => {
    rendered = next;
  };

  function render(entries: ReadonlyArray<CompletedTimeEntry> = [entry]) {
    act(() => {
      root.render(
        <RegistryContext value={registry}>
          <Harness entries={entries} onRender={handleRender} />
        </RegistryContext>
      );
    });
  }

  render();
  const section = container.querySelector("section");

  if (!section) {
    throw new Error("Calendar did not mount");
  }

  Object.assign(section, {
    setPointerCapture() {},
    hasPointerCapture() {
      return false;
    },
    releasePointerCapture() {},
  });

  for (const element of container.querySelectorAll(
    "[data-calendar-scroll], [data-calendar-day]"
  )) {
    element.getBoundingClientRect = () => new DOMRect(0, 0, 100, 1440);
  }

  function pointer(type: string, minutes: number, x = 50, isEmpty = false) {
    const target =
      type === "pointerdown"
        ? container.querySelector(isEmpty ? "[data-calendar-day]" : "button")
        : window;

    if (!target) {
      throw new Error("Calendar pointer target is missing");
    }

    act(() => {
      target.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          button: 0,
          buttons: type === "pointerup" ? 0 : 1,
          pointerId: 1,
          isPrimary: true,
          pointerType: "mouse",
          clientX: x,
          clientY: minutes,
        })
      );
    });
  }

  function click(selector: string) {
    const target = container.querySelector(selector);

    if (!target) {
      throw new Error("Calendar click target is missing");
    }

    act(() => {
      target.dispatchEvent(
        new MouseEvent("click", { bubbles: true, detail: 1 })
      );
    });
  }

  disposals.push(() => {
    act(() => {
      root.unmount();
    });
    registry.dispose();
    container.remove();
  });

  return {
    get editor() {
      if (!rendered) {
        throw new Error("Editor did not mount");
      }

      return rendered.editor;
    },
    get draft() {
      if (!rendered) {
        throw new Error("Editor did not mount");
      }

      return rendered.draft;
    },
    pointer,
    click,
    registry,
    render,
  };
}

describe("form-owned calendar editing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mutations.create.mockResolvedValue(Exit.succeed(entry));
    mutations.update.mockResolvedValue(Exit.succeed(entry));
    mutations.delete.mockResolvedValue(Exit.succeed(null));
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
  });

  afterEach(() => {
    for (const dispose of disposals.splice(0)) {
      dispose();
    }

    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("previews a closed-panel drag and opens an unsaved form only on release", async () => {
    const c = setup();
    c.pointer("pointerdown", 510);
    c.pointer("pointermove", 630);
    expect(c.editor.selection).toBeNull();
    c.pointer("pointerup", 630);
    expect(c.editor.form.state.values).toMatchObject(
      encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
    );
    expect(c.editor.selection?.entry).toBe(entry);
    expect(mutations.update).not.toHaveBeenCalled();
    await act(async () => {
      await c.editor.handleSave();
    });
    expect(mutations.update).toHaveBeenCalledExactlyOnceWith({
      id: entry.id,
      patch: interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
    });
    expect(c.editor.selection).toBeNull();
  });

  it.each(["escape", "invalid-drop", "navigation"])(
    "updates continuously and restores pre-drag edits on %s",
    (reason) => {
      const c = setup();
      act(() => {
        c.editor.handleEdit(entry, zone);
      });
      act(() => {
        c.editor.handleIntervalChange(
          interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
        );
        c.editor.form.setFieldValue("projectId", chosenProjectId);
      });
      c.pointer("pointerdown", 630);
      c.pointer("pointermove", 750);
      expect(c.editor.form.state.values).toMatchObject(
        encoded("2026-10-16T12:00:00Z", "2026-10-16T13:00:00Z")
      );
      expect(c.draft?.startedAt).toStrictEqual(utc("2026-10-16T12:00:00Z"));

      if (reason === "escape") {
        act(() => {
          window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        });
      } else if (reason === "invalid-drop") {
        c.pointer("pointerup", 750, 200);
      } else {
        act(() => {
          c.registry.set(calendarSelectionAtom, {
            focusedDay: DateTime.add(day, { days: 1 }),
          });
        });
      }

      expect(c.editor.form.state.values).toStrictEqual({
        ...encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
        projectId: chosenProjectId,
        activityId: null,
      });
      expect(c.editor.selection?.id).toBe(entry.id);
      expect(mutations.update).not.toHaveBeenCalled();
    }
  );

  it("moves a creation draft continuously and restores its unsaved times on cancellation", () => {
    const c = setup();
    act(() => {
      c.editor.handleCreateFrom(zone, {
        ...interval("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z"),
        projectId: null,
        activityId: null,
      });
    });
    const id = c.editor.selection?.id;
    c.pointer("pointerdown", 210);
    c.pointer("pointermove", 330);
    expect(c.editor.form.state.values).toMatchObject(
      encoded("2026-10-16T05:00:00Z", "2026-10-16T06:00:00Z")
    );
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(c.editor.selection?.id).toBe(id);
    expect(c.editor.form.state.values).toMatchObject(
      encoded("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z")
    );
    expect(mutations.create).not.toHaveBeenCalled();
  });

  it("previews an empty-space selection beside the open draft and leaves it untouched on cancellation", () => {
    const c = setup();
    act(() => {
      c.editor.handleEdit(entry, zone);
    });
    act(() => {
      c.editor.handleIntervalChange(
        interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
      );
      c.editor.form.setFieldValue("projectId", chosenProjectId);
    });
    c.pointer("pointerdown", 61, 50, true);
    c.pointer("pointermove", 120);
    expect(c.editor.form.state.values).toMatchObject(
      encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
    );
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(c.editor.selection?.id).toBe(entry.id);
    expect(c.editor.form.state.values).toStrictEqual({
      ...encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
      projectId: chosenProjectId,
      activityId: null,
    });
  });

  it("keeps an open draft stable across refreshed entries and retains it after save failure", async () => {
    const c = setup();
    act(() => {
      c.editor.handleEdit(entry, zone);
    });
    act(() => {
      c.editor.handleIntervalChange(
        interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
      );
    });
    c.render([
      CompletedTimeEntry.make({
        ...entry,
        stoppedAt: utc("2026-10-16T15:00:00Z"),
      }),
    ]);
    expect(c.editor.selection?.entry).toBe(entry);
    expect(c.editor.form.state.values).toMatchObject(
      encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
    );
    mutations.update.mockResolvedValue(Exit.fail("offline"));
    await act(async () => {
      await c.editor.handleSave();
    });
    expect(c.editor.selection?.id).toBe(entry.id);
    expect(c.draft?.startedAt).toStrictEqual(utc("2026-10-16T10:00:00Z"));
    expect(mutations.toast).toHaveBeenCalledExactlyOnceWith({
      type: "error",
      title: "Couldn't save time entry",
      description: "Something went wrong. Try again.",
    });
  });

  it("creates an ordinary draft from empty-space dragging and saves only on submission", async () => {
    const c = setup();
    c.pointer("pointerdown", 61, 50, true);
    c.pointer("pointermove", 120);
    c.pointer("pointerup", 120);
    expect(c.editor.selection?.entry).toBeNull();
    expect(c.editor.form.state.values).toMatchObject(
      encoded("2026-10-16T01:00:00Z", "2026-10-16T02:00:00Z")
    );
    expect(c.draft?.startedAt).toStrictEqual(utc("2026-10-16T01:00:00Z"));
    expect(mutations.create).not.toHaveBeenCalled();
    await act(async () => {
      await c.editor.handleSave();
    });
    expect(mutations.create).toHaveBeenCalledExactlyOnceWith({
      ...interval("2026-10-16T01:00:00Z", "2026-10-16T02:00:00Z"),
      projectId: null,
      activityId: null,
    });
    expect(c.draft).toBeNull();
  });

  it("previews seeded creation through the same form, and replaces unsaved values", () => {
    const c = setup();
    act(() => {
      c.editor.handleCreateFrom(zone, {
        ...interval("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z"),
        projectId: suggestedProjectId,
        activityId: null,
      });
    });
    expect(c.draft).toMatchObject({
      ...interval("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z"),
      projectId: suggestedProjectId,
    });
    act(() => {
      c.editor.handleEdit(entry, zone);
    });
    expect(c.editor.form.state.values).toStrictEqual({
      ...encoded("2026-10-16T08:00:00Z", "2026-10-16T09:00:00Z"),
      projectId: null,
      activityId: null,
    });
    act(() => {
      c.editor.handleClose();
    });
    expect(c.draft).toBeNull();
  });

  it("closes the panel on a background click but not on an entry click", () => {
    const c = setup();
    act(() => {
      c.editor.handleEdit(entry, zone);
    });
    c.click("button");
    expect(c.editor.selection?.id).toBe(entry.id);
    c.click("[data-calendar-day]");
    expect(c.editor.selection).toBeNull();
  });

  it("ignores gestures, opening, and deleting while a save is in flight", async () => {
    const c = setup();

    const saveGate = Deferred.makeUnsafe<boolean>();
    mutations.update.mockImplementation(async () => {
      await Effect.runPromise(Deferred.await(saveGate));

      return Exit.succeed(entry);
    });
    act(() => {
      c.editor.handleEdit(entry, zone);
    });
    act(() => {
      c.editor.handleIntervalChange(
        interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
      );
    });
    let save: Promise<void> = Promise.resolve();
    await act(async () => {
      save = c.editor.handleSave();
      await Promise.resolve();
    });
    expect(c.editor.isWriting).toBe(true);
    c.pointer("pointerdown", 61, 50, true);
    c.pointer("pointermove", 120);
    c.pointer("pointerup", 120);
    act(() => {
      c.editor.handleCreate(day, []);
    });
    await act(async () => {
      await c.editor.handleDelete();
    });
    expect(c.editor.selection?.id).toBe(entry.id);
    expect(mutations.create).not.toHaveBeenCalled();
    expect(mutations.delete).not.toHaveBeenCalled();
    await act(async () => {
      Effect.runSync(Deferred.succeed(saveGate, true));
      await save;
    });
    expect(mutations.update).toHaveBeenCalledOnce();
    expect(c.editor.selection).toBeNull();
  });

  it("starts a write only after the write before it finishes", async () => {
    const c = setup();

    const saveGate = Deferred.makeUnsafe<boolean>();
    mutations.update.mockImplementation(async () => {
      await Effect.runPromise(Deferred.await(saveGate));

      return Exit.succeed(entry);
    });
    let writes: Promise<[boolean, boolean]> = Promise.resolve([false, false]);
    await act(async () => {
      writes = Promise.all([
        c.editor.writes.update(entry.id, { projectId: chosenProjectId }),
        c.editor.writes.create({
          startedAt: entry.startedAt,
          stoppedAt: entry.stoppedAt,
          projectId: entry.projectId,
          activityId: entry.activityId,
        }),
      ]);
      await Promise.resolve();
    });
    expect(c.editor.isWriting).toBe(true);
    expect(mutations.create).not.toHaveBeenCalled();
    await act(async () => {
      Effect.runSync(Deferred.succeed(saveGate, true));
      await expect(writes).resolves.toStrictEqual([true, true]);
    });
    expect(mutations.create).toHaveBeenCalledOnce();
    expect(c.editor.isWriting).toBe(false);
  });
});
