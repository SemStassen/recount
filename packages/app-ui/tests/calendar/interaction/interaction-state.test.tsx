// @vitest-environment happy-dom
import { RegistryContext } from "@effect/atom-react";
import type { SyncCommand } from "@recount/domain/command";
import { makeTimeEntryFixture } from "@recount/domain/fixtures/time-entry";
import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  TimeEntry,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import type { TimeEntryId } from "@recount/kernel";
import { ProjectId, WorkspaceId } from "@recount/kernel";
import { DateTime, Deferred, Effect, Exit, Schema, Struct } from "effect";
import type { Array } from "effect";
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

import type {
  CommandClient,
  WorkspaceMutation,
} from "../../../src/command/command-client.ts";
import { calendarSelectionAtom } from "../../../src/features/time-entry/calendar-state.ts";
import {
  calendarDayProps,
  calendarEntryProps,
  calendarScrollProps,
} from "../../../src/features/time-entry/calendar/interaction/calendar-dom.ts";
import { useCalendarInteraction } from "../../../src/features/time-entry/calendar/interaction/use-calendar-interaction.ts";
import { useTimeEntryEditor } from "../../../src/features/time-entry/time-entry-editor/use-time-entry-editor.ts";
import type { TimeEntryEditor } from "../../../src/features/time-entry/time-entry-editor/use-time-entry-editor.ts";
import type { TimeEntryPreview } from "../../../src/features/time-entry/time-entry-editor/use-time-entry-preview.ts";
import type { ToastContent } from "../../../src/lib/make-exit-toast.ts";
import type { Analytics } from "../../../src/runtime/analytics.ts";
import type { CurrentWorkspace } from "../../../src/runtime/current-workspace.ts";
import type {
  Toaster,
  WorkspaceUiServices,
} from "../../../src/runtime/ui-services.ts";
import type { ToastedFailure } from "../../../src/runtime/with-exit-toast.ts";

vi.mock(import("../../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

// Use TanStack's real form store without the styled field-control extensions.
// oxlint-disable-next-line vitest/prefer-import-in-mock -- This mock replaces the module with a smaller test implementation.
vi.mock("#components/app-form.tsx", async () => {
  const { revalidateLogic, useForm } = await import("@tanstack/react-form");
  const effect = await import("effect");
  const { useWorkspaceRunner } = await import("#runtime/use-runner.ts");

  return {
    useWorkspaceForm: <
      S extends Schema.ConstraintDecoder<unknown>,
      A = unknown,
    >({
      formId,
      schema,
      defaultValues,
      onSubmit,
      onSuccess,
    }: {
      readonly formId?: string;
      readonly schema: S;
      readonly defaultValues: S["Encoded"];
      readonly onSubmit: (props: {
        readonly value: S["Type"];
      }) => Effect.Effect<A, ToastedFailure, WorkspaceUiServices>;
      readonly onSuccess?:
        | ((props: {
            readonly value: S["Type"];
            readonly result: A;
          }) =>
            | Effect.Effect<unknown, ToastedFailure, WorkspaceUiServices>
            | undefined)
        | ((props: { readonly value: S["Type"]; readonly result: A }) => void);
    }) => {
      const [runEffect] = useWorkspaceRunner();

      const options = {
        defaultValues,
        validationLogic: revalidateLogic(),
        validators: {
          onDynamic: {
            "~standard": effect.Schema.toStandardSchemaV1(schema)["~standard"],
          },
        },
        onSubmit: async ({ value }: { readonly value: S["Encoded"] }) => {
          const decoded = effect.Schema.decodeSync(schema)(value);

          await runEffect(
            onSubmit({ value: decoded }).pipe(
              effect.Effect.flatMap((result) => {
                if (onSuccess === undefined) {
                  return effect.Effect.void;
                }

                const next = onSuccess({ value: decoded, result });

                return effect.Effect.isEffect(next) ? next : effect.Effect.void;
              })
            )
          );
        },
      };

      return useForm(formId === undefined ? options : { ...options, formId });
    },
  };
});

type EditableFields = Pick<TimeEntry, "interval" | "projectId" | "activityId">;

const calendar = vi.hoisted(() => ({
  settled: vi.fn<() => Promise<void>>(),
}));

const mutations = vi.hoisted(() => ({
  create:
    vi.fn<(payload: EditableFields) => Promise<Exit.Exit<TimeEntry, string>>>(),
  update:
    vi.fn<
      (payload: {
        id: TimeEntryId;
        patch: Partial<EditableFields>;
      }) => Promise<Exit.Exit<TimeEntry, string>>
    >(),
  delete:
    vi.fn<(payload: { id: TimeEntryId }) => Promise<Exit.Exit<null, string>>>(),
  toast: vi.fn<(toast: ToastContent) => void>(),
}));

async function send(command: SyncCommand) {
  if (Schema.is(CreateTimeEntryCommand)(command)) {
    return await mutations.create(
      Struct.pick(command, ["interval", "projectId", "activityId"])
    );
  }

  if (Schema.is(UpdateTimeEntryCommand)(command)) {
    return await mutations.update({
      id: command.timeEntryId,
      patch: command.patch,
    });
  }

  if (Schema.is(DeleteTimeEntryCommand)(command)) {
    return await mutations.delete({ id: command.timeEntryId });
  }

  throw new Error(`The editor does not push ${command._tag}`);
}

// oxlint-disable-next-line vitest/prefer-import-in-mock -- This mock replaces the module with a smaller test implementation.
vi.mock("#runtime/use-runner.ts", async () => {
  const { isSyncCommand } = await import("@recount/domain/command");
  const effect = await import("effect");
  const { CommandClient } = await import("#command/command-client.ts");
  const { CurrentWorkspace } = await import("#runtime/current-workspace.ts");
  const { Toaster } = await import("#runtime/ui-services.ts");
  const { Analytics } = await import("#runtime/analytics.ts");

  function mutate(
    workspaceId: WorkspaceId,
    mutation: WorkspaceMutation
  ): Effect.Effect<never>;
  function mutate(
    _workspaceId: WorkspaceId,
    mutation: WorkspaceMutation
  ): Effect.Effect<void> {
    return effect.Effect.gen(function* () {
      const command = effect.Array.isArray<WorkspaceMutation>(mutation)
        ? mutation[0]
        : mutation;

      if (!isSyncCommand(command)) {
        return yield* effect.Effect.die(
          new Error(`The editor does not push ${command._tag}`)
        );
      }

      const exit = yield* effect.Effect.promise(
        async () => await send(command)
      );

      if (effect.Exit.isFailure(exit)) {
        return yield* effect.Effect.die(exit.cause);
      }

      return yield* effect.Effect.void;
    });
  }

  const react = await import("react");

  return {
    useWorkspaceRunner: () => {
      const [pendingCount, setPendingCount] = react.useState(0);

      const runEffect = async <A,>(
        run: Effect.Effect<
          A,
          never,
          CommandClient | CurrentWorkspace | Toaster | Analytics
        >
      ) => {
        setPendingCount((count) => count + 1);

        try {
          return await effect.Effect.runPromiseExit(
            run.pipe(
              effect.Effect.provideService(CommandClient, { mutate }),
              effect.Effect.provideService(CurrentWorkspace, {
                id: WorkspaceId.make("00000000-0000-7000-8000-000000000001"),
              }),
              effect.Effect.provideService(Toaster, {
                add: (toast) =>
                  effect.Effect.sync(() => {
                    mutations.toast(toast);
                  }),
              }),
              effect.Effect.provide(Analytics.noopLayer)
            )
          );
        } finally {
          setPendingCount((count) => count - 1);
        }
      };

      return [runEffect, pendingCount > 0] as const;
    },
  };
});

// oxlint-disable-next-line vitest/prefer-import-in-mock -- The real query needs the RPC client, so this mock replaces the module.
vi.mock("#features/time-entry/calendar-time-entries-query.ts", () => ({
  calendarTimeEntriesQuery: {},
}));

// The signed-in Workspace Member owns new entries; the real query needs the RPC client.
// oxlint-disable-next-line vitest/prefer-import-in-mock -- This mock replaces the module with a smaller test implementation.
vi.mock("#atoms/workspace-member.ts", () => ({
  getSelfWorkspaceMemberQuery: {},
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- This mock replaces the module with a smaller test implementation.
vi.mock("#atoms/use-workspace-query.ts", () => ({
  useWorkspaceQuerySuspense: () => ({
    id: "00000000-0000-7000-8000-000000000003",
  }),
  useWorkspaceQuerySettled: () => calendar.settled,
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- This mock stubs side-effect helpers while keeping runtime exports like localStorageAtomRuntime.
vi.mock("#runtime/runtime.ts", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../../src/runtime/runtime.ts")>();

  const effect = await import("effect");

  return {
    ...actual,
    trackEventSync: vi.fn<() => void>(),
    reportFailureSync: vi.fn<() => void>(),
    reportFailure: () => effect.Effect.void,
  };
});

const chosenProjectId = ProjectId.make("00000000-0000-7000-8000-000000000101");

const suggestedProjectId = ProjectId.make(
  "00000000-0000-7000-8000-000000000102"
);

const utc = DateTime.makeUnsafe;

const interval = (start: string, stop: string) => ({
  start: utc(start),
  end: utc(stop),
});

const disposals: Array<() => void> = [];

const zone = DateTime.zoneMakeNamedUnsafe("UTC");

const day = DateTime.setZone(utc("2026-10-16T00:00:00Z"), zone);

const entry = makeTimeEntryFixture({
  interval: interval("2026-10-16T08:00:00Z", "2026-10-16T09:00:00Z"),
});

interface Rendered {
  readonly editor: TimeEntryEditor;
  readonly draft: TimeEntryPreview | null;
}

interface HarnessProps {
  readonly entries: ReadonlyArray<TimeEntry>;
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

  function render(entries: ReadonlyArray<TimeEntry> = [entry]) {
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
    calendar.settled.mockResolvedValue();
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
    expect(c.editor.form.state.values).toMatchObject({
      interval: interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
    });
    expect(c.editor.selection).toMatchObject({ kind: "edit", entry });
    expect(mutations.update).not.toHaveBeenCalled();
    await act(async () => {
      await c.editor.form.handleSubmit();
    });
    expect(mutations.update).toHaveBeenCalledExactlyOnceWith({
      id: entry.id,
      patch: {
        interval: interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
      },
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
      expect(c.editor.form.state.values).toMatchObject({
        interval: interval("2026-10-16T12:00:00Z", "2026-10-16T13:00:00Z"),
      });
      expect(c.draft?.interval.start).toStrictEqual(
        utc("2026-10-16T12:00:00Z")
      );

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
        interval: interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
        projectId: chosenProjectId,
        activityId: null,
        notes: "",
      });
      expect(c.editor.selection?.id).toBe(entry.id);
      expect(mutations.update).not.toHaveBeenCalled();
    }
  );

  it("moves a creation draft continuously and restores its unsaved times on cancellation", () => {
    const c = setup();
    act(() => {
      c.editor.handleCreateFrom(zone, {
        interval: interval("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z"),
        projectId: null,
        activityId: null,
      });
    });
    const id = c.editor.selection?.id;
    c.pointer("pointerdown", 210);
    c.pointer("pointermove", 330);
    expect(c.editor.form.state.values).toMatchObject({
      interval: interval("2026-10-16T05:00:00Z", "2026-10-16T06:00:00Z"),
    });
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(c.editor.selection?.id).toBe(id);
    expect(c.editor.form.state.values).toMatchObject({
      interval: interval("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z"),
    });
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
    expect(c.editor.form.state.values).toMatchObject({
      interval: interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
    });
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(c.editor.selection?.id).toBe(entry.id);
    expect(c.editor.form.state.values).toStrictEqual({
      interval: interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
      projectId: chosenProjectId,
      activityId: null,
      notes: "",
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
      TimeEntry.make({
        ...entry,
        interval: { ...entry.interval, end: utc("2026-10-16T15:00:00Z") },
      }),
    ]);
    expect(c.editor.selection).toMatchObject({ kind: "edit", entry });
    expect(c.editor.form.state.values).toMatchObject({
      interval: interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z"),
    });
    mutations.update.mockResolvedValue(Exit.fail("offline"));
    await act(async () => {
      await c.editor.form.handleSubmit();
    });
    expect(c.editor.selection?.id).toBe(entry.id);
    expect(c.draft?.interval.start).toStrictEqual(utc("2026-10-16T10:00:00Z"));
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
    expect(c.editor.selection?.kind).toBe("new");
    expect(c.editor.form.state.values).toMatchObject({
      interval: interval("2026-10-16T01:00:00Z", "2026-10-16T02:00:00Z"),
    });
    expect(c.draft?.interval.start).toStrictEqual(utc("2026-10-16T01:00:00Z"));
    expect(mutations.create).not.toHaveBeenCalled();
    await act(async () => {
      await c.editor.form.handleSubmit();
    });
    expect(mutations.create).toHaveBeenCalledExactlyOnceWith({
      interval: interval("2026-10-16T01:00:00Z", "2026-10-16T02:00:00Z"),
      projectId: null,
      activityId: null,
    });
    expect(c.draft).toBeNull();
  });

  it("previews seeded creation through the same form, and replaces unsaved values", () => {
    const c = setup();
    act(() => {
      c.editor.handleCreateFrom(zone, {
        interval: interval("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z"),
        projectId: suggestedProjectId,
        activityId: null,
      });
    });
    expect(c.draft).toMatchObject({
      interval: interval("2026-10-16T03:00:00Z", "2026-10-16T04:00:00Z"),
      projectId: suggestedProjectId,
    });
    act(() => {
      c.editor.handleEdit(entry, zone);
    });
    expect(c.editor.form.state.values).toStrictEqual({
      interval: interval("2026-10-16T08:00:00Z", "2026-10-16T09:00:00Z"),
      projectId: null,
      activityId: null,
      notes: "",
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
      save = c.editor.form.handleSubmit();
      await Promise.resolve();
    });
    expect(c.editor.isWritePending).toBe(true);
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

  it("keeps the draft open until the calendar has read the save", async () => {
    const c = setup();

    const calendarGate = Deferred.makeUnsafe<boolean>();
    calendar.settled.mockImplementation(async () => {
      await Effect.runPromise(Deferred.await(calendarGate));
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
      save = c.editor.form.handleSubmit();
      await Promise.resolve();
    });
    expect(mutations.update).toHaveBeenCalledOnce();
    expect(calendar.settled).toHaveBeenCalledOnce();
    expect(c.editor.selection?.id).toBe(entry.id);
    expect(c.editor.isWritePending).toBe(true);
    await act(async () => {
      Effect.runSync(Deferred.succeed(calendarGate, true));
      await save;
    });
    expect(c.editor.selection).toBeNull();
    expect(c.editor.isWritePending).toBe(false);
  });

  it("does not wait for the calendar after a failed save", async () => {
    const c = setup();
    mutations.update.mockResolvedValue(Exit.fail("offline"));
    act(() => {
      c.editor.handleEdit(entry, zone);
    });
    act(() => {
      c.editor.handleIntervalChange(
        interval("2026-10-16T10:00:00Z", "2026-10-16T11:00:00Z")
      );
    });
    await act(async () => {
      await c.editor.form.handleSubmit();
    });
    expect(calendar.settled).not.toHaveBeenCalled();
    expect(c.editor.selection?.id).toBe(entry.id);
  });
});
