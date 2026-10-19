// @vitest-environment happy-dom
/* oxlint-disable eslint/require-await -- Async React act flushes React effects and Effect RPC tasks even when the callback only sends an event. */
/* oxlint-disable vitest/prefer-import-in-mock -- These mocks deliberately replace UI and runtime adapters with smaller test implementations. */
import { RegistryContext } from "@effect/atom-react";
import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { DateTime, Deferred, Effect, Exit, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { act, StrictMode, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { calendarSelectionAtom } from "../../src/features/time-tracking/calendar/calendar-state.ts";
import { useCalendarInteraction } from "../../src/features/time-tracking/calendar/use-calendar-interaction.ts";
import {
  TimeEntryEditorOperations,
  TimeEntryEditorWriteError,
} from "../../src/features/time-tracking/time-entry-editor/time-entry-editor-operations.ts";
import { timeEntryFieldsSchema } from "../../src/features/time-tracking/time-entry-editor/time-entry-editor-state.ts";
import type { TimeEntryWrite } from "../../src/features/time-tracking/time-entry-editor/time-entry-editor-state.ts";
import { useTimeEntryEditor } from "../../src/features/time-tracking/time-entry-editor/use-time-entry-editor.ts";
import type { TimeEntryEditor } from "../../src/features/time-tracking/time-entry-editor/use-time-entry-editor.ts";
import { changedValues } from "../../src/lib/utils/changed-values.ts";

vi.mock("#env.ts", () => ({
  env: {
    VITE_BACKEND_URL: "https://api.example.test",
    VITE_POSTHOG_HOST: "https://posthog.example.test",
  },
}));

type EditableFields = Pick<
  CompletedTimeEntry,
  "startedAt" | "stoppedAt" | "projectId" | "activityId"
>;

const mutations = vi.hoisted(() => ({
  create:
    vi.fn<
      (input: {
        payload: EditableFields;
      }) => Promise<Exit.Exit<CompletedTimeEntry, string>>
    >(),
  update:
    vi.fn<
      (input: {
        payload: { id: TimeEntryId; patch: Partial<EditableFields> };
      }) => Promise<Exit.Exit<CompletedTimeEntry, string>>
    >(),
  delete:
    vi.fn<
      (input: {
        payload: { id: TimeEntryId };
      }) => Promise<Exit.Exit<null, string>>
    >(),
  toast: vi.fn<(input: { type: "error"; title: string }) => void>(),
}));

vi.mock("@recount/ui/toast", () => {
  const manager = { add: mutations.toast };

  return { useToastManager: () => manager };
});

const operations = TimeEntryEditorOperations.of({
  write: (request) =>
    Effect.gen(function* () {
      const { draft } = request;

      if (request.kind === "delete") {
        yield* yield* Effect.promise(
          async () => await mutations.delete({ payload: { id: draft.id } })
        );

        return;
      }

      const values = yield* Schema.decodeEffect(timeEntryFieldsSchema)(
        draft.values
      );

      const baseline = draft.entry;

      const result = baseline
        ? yield* Effect.promise(
            async () =>
              await mutations.update({
                payload: {
                  id: draft.id,
                  patch: changedValues(baseline, values),
                },
              })
          )
        : yield* Effect.promise(
            async () => await mutations.create({ payload: values })
          );

      yield* result;
    }).pipe(Effect.mapError(() => new TimeEntryEditorWriteError())),
});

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

function changeInterval(
  editor: TimeEntryEditor,
  times: ReturnType<typeof encoded>
) {
  editor.handleFieldChange({
    field: "startedAt",
    value: times.startedAt,
  });
  editor.handleFieldChange({
    field: "stoppedAt",
    value: times.stoppedAt,
  });
}

interface HarnessProps {
  readonly entries: ReadonlyArray<CompletedTimeEntry>;
  readonly onRender: (editor: TimeEntryEditor) => void;
  readonly operationService: Parameters<typeof useTimeEntryEditor>[0];
}

function Harness({ entries, onRender, operationService }: HarnessProps) {
  const editor = useTimeEntryEditor(operationService);

  const interaction = useCalendarInteraction({ timeEntries: entries, editor });

  useLayoutEffect(() => {
    onRender(editor);
  });

  return (
    <section {...interaction.rootProps}>
      <div data-calendar-scroll={true}>
        <div data-calendar-day={day.epochMilliseconds}>
          <button
            type="button"
            data-calendar-entry={editor.preview?.id ?? entry.id}
            data-calendar-action="move"
          >
            Entry
          </button>
        </div>
      </div>
    </section>
  );
}

const disposals: Array<() => Promise<void>> = [];

async function setup(operationService = operations) {
  const registry = AtomRegistry.make();
  registry.set(calendarSelectionAtom, { focusedDay: day, view: "day" });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  let editor: TimeEntryEditor | undefined;

  const handleRender = (next: TimeEntryEditor) => {
    editor = next;
  };

  async function render(entries: ReadonlyArray<CompletedTimeEntry> = [entry]) {
    await act(async () => {
      root.render(
        <RegistryContext value={registry}>
          <StrictMode>
            <Harness
              entries={entries}
              onRender={handleRender}
              operationService={operationService}
            />
          </StrictMode>
        </RegistryContext>
      );
    });
  }

  await render();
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

  function dispatchPointer(
    type: string,
    minutes: number,
    x = 50,
    isEmpty = false
  ) {
    const target =
      type === "pointerdown"
        ? container.querySelector(isEmpty ? "[data-calendar-day]" : "button")
        : window;

    if (!target) {
      throw new Error("Calendar pointer target is missing");
    }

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
  }

  async function pointer(
    type: string,
    minutes: number,
    x = 50,
    isEmpty = false
  ) {
    await act(async () => {
      dispatchPointer(type, minutes, x, isEmpty);
    });
  }

  const dispose = async () => {
    await act(async () => {
      root.unmount();
    });
    registry.dispose();
    container.remove();
  };

  disposals.push(dispose);

  return {
    get editor() {
      if (!editor) {
        throw new Error("Editor did not mount");
      }

      return editor;
    },
    pointer,
    async quickRelease() {
      await act(async () => {
        dispatchPointer("pointerdown", 510);
        dispatchPointer("pointerup", 630);
      });
    },
    async unmount() {
      const index = disposals.indexOf(dispose);

      if (index !== -1) {
        disposals.splice(index, 1);
        await dispose();
      }
    },
    registry,
    render,
  };
}

describe("actor-owned calendar editing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mutations.create.mockResolvedValue(Exit.succeed(entry));
    mutations.update.mockResolvedValue(Exit.succeed(entry));
    mutations.delete.mockResolvedValue(Exit.succeed(null));
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
  });

  afterEach(async () => {
    for (const dispose of disposals.splice(0)) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- React roots must finish unmounting sequentially.
      await dispose();
    }

    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("previews a closed-panel drag and opens an unsaved form only on release", async () => {
    const c = await setup();
    await c.pointer("pointerdown", 510);
    await c.pointer("pointermove", 630);
    expect(c.editor.selection).toBeNull();
    await c.pointer("pointerup", 630);
    expect(c.editor.selection?.values).toMatchObject(
      encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
    );
    expect(c.editor.selection?.entry).toBe(entry);
    expect(mutations.update).not.toHaveBeenCalled();
    await act(async () => {
      c.editor.handleSubmit();
    });
    expect(mutations.update).toHaveBeenCalledExactlyOnceWith({
      payload: {
        id: entry.id,
        patch: interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
      },
    });
    expect(c.editor.selection).toBeNull();
  });

  it.each(["escape", "invalid-drop", "navigation"])(
    "updates continuously and restores pre-drag edits on %s",
    async (reason) => {
      const c = await setup();
      await act(async () => {
        c.editor.handleEdit(entry, zone);
      });
      await act(async () => {
        changeInterval(
          c.editor,
          encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
        );
        c.editor.handleFieldChange({
          field: "projectId",
          value: "chosen-project",
        });
      });
      await c.pointer("pointerdown", 630);
      await c.pointer("pointermove", 750);
      expect(c.editor.selection?.values).toMatchObject(
        encoded("2026-10-16T12:00:00Z", "2026-10-16T13:00:00Z")
      );
      expect(c.editor.preview?.startedAt).toStrictEqual(
        utc("2026-10-16T12:00:00Z")
      );

      if (reason === "escape") {
        await act(async () => {
          window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        });
      } else if (reason === "invalid-drop") {
        await c.pointer("pointerup", 750, 200);
      } else {
        await act(async () => {
          c.registry.set(calendarSelectionAtom, {
            focusedDay: DateTime.add(day, { days: 1 }),
            view: "week",
          });
        });
      }

      expect(c.editor.selection?.values).toStrictEqual({
        ...encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
        projectId: "chosen-project",
        activityId: null,
      });
      expect(c.editor.selection?.id).toBe(entry.id);
      expect(mutations.update).not.toHaveBeenCalled();
    }
  );

  it("moves a creation draft continuously and restores its unsaved times on cancellation", async () => {
    const c = await setup();
    await act(async () => {
      c.editor.handleCreate(day, {
        ...encoded("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z"),
        projectId: null,
        activityId: null,
      });
    });
    const id = c.editor.selection?.id;
    await c.pointer("pointerdown", 210);
    await c.pointer("pointermove", 330);
    expect(c.editor.selection?.values).toMatchObject(
      encoded("2026-10-16T05:00:00Z", "2026-10-16T06:00:00Z")
    );
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(c.editor.selection?.id).toBe(id);
    expect(c.editor.selection?.values).toMatchObject(
      encoded("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z")
    );
    expect(mutations.create).not.toHaveBeenCalled();
  });

  it("restores the existing draft when a new empty-space selection is cancelled", async () => {
    const c = await setup();
    await act(async () => {
      c.editor.handleEdit(entry, zone);
    });
    await act(async () => {
      changeInterval(
        c.editor,
        encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
      );
      c.editor.handleFieldChange({
        field: "projectId",
        value: "chosen-project",
      });
    });
    await c.pointer("pointerdown", 61, 50, true);
    await c.pointer("pointermove", 120);
    expect(c.editor.selection?.values).toMatchObject(
      encoded("2026-10-16T01:00:00Z", "2026-10-16T02:00:00Z")
    );
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(c.editor.selection?.id).toBe(entry.id);
    expect(c.editor.selection?.values).toStrictEqual({
      ...encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
      projectId: "chosen-project",
      activityId: null,
    });
  });

  it("keeps an open draft stable across refreshed entries and retains it after save failure", async () => {
    const c = await setup();
    await act(async () => {
      c.editor.handleEdit(entry, zone);
    });
    await act(async () => {
      changeInterval(
        c.editor,
        encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
      );
    });
    await c.render([
      CompletedTimeEntry.make({
        ...entry,
        stoppedAt: utc("2026-10-16T15:00:00Z"),
      }),
    ]);
    expect(c.editor.selection?.entry).toBe(entry);
    expect(c.editor.selection?.values).toMatchObject(
      encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
    );
    mutations.update.mockResolvedValue(Exit.fail("offline"));
    await act(async () => {
      c.editor.handleSubmit();
    });
    expect(c.editor.selection?.id).toBe(entry.id);
    expect(c.editor.preview?.startedAt).toStrictEqual(
      utc("2026-10-16T10:00:00Z")
    );
    expect(mutations.toast).toHaveBeenCalledExactlyOnceWith({
      type: "error",
      title: "Couldn't save time entry",
    });
  });

  it("creates an ordinary draft from empty-space dragging and saves only on submission", async () => {
    const c = await setup();
    await c.pointer("pointerdown", 61, 50, true);
    await c.pointer("pointermove", 120);
    await c.pointer("pointerup", 120);
    expect(c.editor.selection?.entry).toBeNull();
    expect(c.editor.selection?.values).toMatchObject(
      encoded("2026-10-16T01:00:00Z", "2026-10-16T02:00:00Z")
    );
    expect(c.editor.preview?.startedAt).toStrictEqual(
      utc("2026-10-16T01:00:00Z")
    );
    expect(mutations.create).not.toHaveBeenCalled();
    await act(async () => {
      c.editor.handleSubmit();
    });
    expect(mutations.create).toHaveBeenCalledExactlyOnceWith({
      payload: {
        ...interval("2026-10-16T01:00:00Z", "2026-10-16T02:00:00Z"),
        projectId: null,
        activityId: null,
      },
    });
    expect(c.editor.preview).toBeNull();
  });

  it("previews button and suggestion creation through the same actor, and replaces unsaved values", async () => {
    const c = await setup();
    await act(async () => {
      c.editor.handleCreate(day);
    });
    expect(c.editor.preview?.startedAt.epochMilliseconds).toBe(
      day.epochMilliseconds
    );
    await act(async () => {
      c.editor.handleCreate(day, {
        ...encoded("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z"),
        projectId: "suggested-project",
        activityId: null,
      });
    });
    expect(c.editor.preview).toMatchObject({
      ...interval("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z"),
      projectId: "suggested-project",
    });
    await act(async () => {
      c.editor.handleEdit(entry, zone);
    });
    expect(c.editor.selection?.values).toStrictEqual({
      ...encoded("2026-10-16T08:00:00Z", "2026-10-16T09:00:00Z"),
      projectId: null,
      activityId: null,
    });
    await act(async () => {
      c.editor.handleClose();
    });
    expect(c.editor.preview).toBeNull();
  });

  it("handles a quick release in the same turn as the pointer press", async () => {
    const c = await setup();
    await c.quickRelease();
    expect(c.editor.canGesture).toBe(true);
    expect(c.editor.selection?.values).toMatchObject(
      encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
    );
    expect(mutations.update).not.toHaveBeenCalled();
  });

  it("ignores submission during a drag and releases native resources on unmount", async () => {
    const c = await setup();
    await c.pointer("pointerdown", 510);
    await c.pointer("pointermove", 630);
    await act(async () => {
      c.editor.handleSubmit();
    });
    expect(c.editor.canGesture).toBe(false);
    expect(mutations.update).not.toHaveBeenCalled();
    await c.unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalledWith(1);
  });

  it("keeps the newer draft open when an earlier save succeeds", async () => {
    const pending = Deferred.makeUnsafe<boolean, TimeEntryEditorWriteError>();

    const pendingOperations = TimeEntryEditorOperations.of({
      write: () => Deferred.await(pending).pipe(Effect.asVoid),
    });

    const c = await setup(pendingOperations);
    await act(async () => {
      c.editor.handleEdit(entry, zone);
    });
    await act(async () => {
      changeInterval(
        c.editor,
        encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
      );
    });
    await act(async () => {
      c.editor.handleSubmit();
    });
    expect(c.editor.isSaving).toBe(true);

    const other = CompletedTimeEntry.make({
      ...entry,
      id: TimeEntryId.make("00000000-0000-7000-8000-000000000099"),
    });

    await act(async () => {
      c.editor.handleEdit(other, zone);
    });
    await act(async () => {
      await Effect.runPromise(Deferred.succeed(pending, true));
    });
    expect(c.editor.selection?.entry).toBe(other);
    expect(c.editor.canGesture).toBe(true);
  });

  it("closes an unchanged update without writing and rejects invalid intervals", async () => {
    const c = await setup();
    await act(async () => {
      c.editor.handleEdit(entry, zone);
    });
    await act(async () => {
      c.editor.handleSubmit();
    });
    expect(c.editor.selection).toBeNull();
    expect(mutations.update).not.toHaveBeenCalled();
    await act(async () => {
      c.editor.handleEdit(entry, zone);
    });
    await act(async () => {
      c.editor.handleFieldChange({
        field: "stoppedAt",
        value: utc("2026-10-16T07:00:00Z").epochMilliseconds,
      });
    });
    await act(async () => {
      c.editor.handleSubmit();
    });
    expect(c.editor.validationError).not.toBeNull();
    expect(c.editor.preview).toBeNull();
    expect(c.editor.canGesture).toBe(true);
    expect(mutations.update).not.toHaveBeenCalled();
  });

  it("retains failed deletes and closes after an explicit successful retry", async () => {
    mutations.delete.mockResolvedValueOnce(Exit.fail("offline"));
    const c = await setup();
    await act(async () => {
      c.editor.handleEdit(entry, zone);
    });
    await act(async () => {
      c.editor.handleDelete();
    });
    expect(c.editor.selection?.id).toBe(entry.id);
    expect(c.editor.writeError).toBe("Couldn't delete time entry");
    await act(async () => {
      c.editor.handleDelete();
    });
    expect(c.editor.selection).toBeNull();
    expect(mutations.delete).toHaveBeenCalledTimes(2);
  });

  it("interrupts a pending write when the owning page unmounts", async () => {
    const acquire = vi.fn<() => void>();
    const release = vi.fn<() => void>();

    const scopedOperations = TimeEntryEditorOperations.of({
      write: () =>
        Effect.acquireRelease(Effect.sync(acquire), () =>
          Effect.sync(release)
        ).pipe(Effect.andThen(Effect.never), Effect.scoped),
    });

    const c = await setup(scopedOperations);
    await act(async () => {
      c.editor.handleCreate(day);
    });
    await act(async () => {
      c.editor.handleSubmit();
    });
    expect(acquire).toHaveBeenCalledOnce();
    await c.unmount();
    expect(release).toHaveBeenCalledOnce();
  });

  it("keeps overlapping submissions independent when an older write fails", async () => {
    const first = Deferred.makeUnsafe<boolean, TimeEntryEditorWriteError>();
    const second = Deferred.makeUnsafe<boolean, TimeEntryEditorWriteError>();
    const requests: Array<TimeEntryWrite> = [];

    const pendingOperations = TimeEntryEditorOperations.of({
      write: (request) =>
        Effect.gen(function* () {
          requests.push(request);
          yield* Deferred.await(requests.length === 1 ? first : second);
        }),
    });

    const c = await setup(pendingOperations);
    await act(async () => {
      c.editor.handleCreate(day);
      c.editor.handleSubmit();
    });
    await act(async () => {
      c.editor.handleClose();
      c.editor.handleCreate(day, {
        ...encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
        projectId: null,
        activityId: null,
      });
      c.editor.handleSubmit();
    });
    expect(requests).toHaveLength(2);
    expect(requests[0]?.draft.values.startedAt).toBe(day.epochMilliseconds);
    expect(requests[1]?.draft.values).toMatchObject(
      encoded("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
    );
    expect(requests[0]?.requestId).not.toBe(requests[1]?.requestId);
    await act(async () => {
      await Effect.runPromise(
        Deferred.fail(first, new TimeEntryEditorWriteError())
      );
    });
    expect(c.editor.isSaving).toBe(true);
    expect(c.editor.writeError).toBeNull();
    expect(c.editor.selection?.id).toBe(requests[1]?.draft.id);
    expect(mutations.toast).toHaveBeenCalledOnce();
    await act(async () => {
      await Effect.runPromise(Deferred.succeed(second, true));
    });
    expect(c.editor.selection).toBeNull();
    expect(c.editor.canGesture).toBe(true);
  });

  it.each(["replace", "close"])(
    "discards a live gesture proposal when the draft is %s",
    async (action) => {
      const c = await setup();
      await act(async () => {
        c.editor.handleEdit(entry, zone);
      });
      await c.pointer("pointerdown", 510);
      await c.pointer("pointermove", 630);
      await act(async () => {
        if (action === "replace") {
          c.editor.handleCreate(day);
        } else {
          c.editor.handleClose();
        }
      });
      // Releasing the old native pointer cannot commit into the new draft.
      await c.pointer("pointerup", 750);
      expect(c.editor.canGesture).toBe(true);
      expect(window.cancelAnimationFrame).toHaveBeenCalledWith(1);

      const expectedStart = action === "replace" ? day.epochMilliseconds : null;
      expect(c.editor.selection?.entry ?? null).toBeNull();
      expect(c.editor.selection?.values.startedAt ?? null).toBe(expectedStart);
      expect(c.editor.preview?.startedAt.epochMilliseconds ?? null).toBe(
        expectedStart
      );
    }
  );

  it.each(["close", "session-completion"])(
    "releases a pointer handle on %s even without callback cleanup",
    async (reason) => {
      const stop = vi.fn<() => void>();
      const c = await setup();
      const instant = utc("2026-10-16T08:30:00Z");
      await act(async () => {
        c.editor.handleGesturePress({
          session: {
            id: "cold-pointer",
            subscribe: (_send, onEnd) => {
              if (reason === "session-completion") {
                onEnd();
              }

              return () => {};
            },
            startAutoscroll: () => () => {},
            cancel: () => {},
            stop,
          },
          entryId: entry.id,
          entry,
          draftId: entry.id,
          zone,
          hit: { instant, floor: instant, nearest: instant },
          mode: "move",
          rangeStart: utc(day.epochMilliseconds),
          rangeEnd: utc(DateTime.add(day, { days: 1 }).epochMilliseconds),
        });
      });

      expect(c.editor.canGesture).toBe(reason !== "close");

      if (reason === "close") {
        await act(async () => {
          c.editor.handleClose();
        });
      }

      expect(stop).toHaveBeenCalledOnce();
      expect(c.editor.selection).toBeNull();
      expect(c.editor.canGesture).toBe(true);
    }
  );
});
