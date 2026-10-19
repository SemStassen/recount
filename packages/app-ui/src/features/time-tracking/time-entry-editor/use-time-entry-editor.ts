import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import { useToastManager } from "@recount/ui/toast";
import { useActor } from "@xstate/react";
import { Effect } from "effect";
import type { Context, DateTime } from "effect";
import { useMemo } from "react";

import {
  createTimeEntryEditorMachine,
  selectTimeEntryEditorView,
} from "./time-entry-editor-machine.ts";
import type {
  CalendarGesturePress,
  TimeEntryFieldChange,
} from "./time-entry-editor-machine.ts";
import type { TimeEntryEditorOperations } from "./time-entry-editor-operations.ts";
import type { TimeEntryFormValues } from "./time-entry-editor-state.ts";

/** React owns the actor. Effect owns each RPC invocation until its AbortSignal fires. */
export function useTimeEntryEditor(
  operations: Context.Service.Shape<typeof TimeEntryEditorOperations>
) {
  const toast = useToastManager();

  const machine = useMemo(
    () =>
      createTimeEntryEditorMachine(async (request, signal) => {
        await Effect.runPromise(operations.write(request), { signal });
      }),
    [operations]
  );

  const [snapshot, send, actor] = useActor(
    machine.provide({
      actions: {
        reportWriteFailure: ({ event }) => {
          toast.add({
            type: "error",
            title:
              event.kind === "save"
                ? "Couldn't save time entry"
                : "Couldn't delete time entry",
          });
        },
      },
    })
  );

  function handleCreate(day: DateTime.Zoned, values?: TimeEntryFormValues) {
    send({
      type: "createOpened",
      id: TimeEntryId.make(generateUUID()),
      day,
      values,
    });
  }

  function handleEdit(entry: CompletedTimeEntry, zone: DateTime.TimeZone) {
    send({ type: "entryOpened", entry, zone });
  }

  function handleGesturePress(press: CalendarGesturePress) {
    const current = actor.getSnapshot();

    if (
      current.status !== "active" ||
      !selectTimeEntryEditorView(current).canGesture
    ) {
      press.session.stop();

      return;
    }

    send({ type: "gesturePressed", ...press });
  }

  return {
    ...selectTimeEntryEditorView(snapshot),
    isReady: snapshot.status === "active",
    handleCreate,
    handleEdit,
    handleGesturePress,
    handleFieldChange: (event: TimeEntryFieldChange) => {
      send({ type: "fieldChanged", ...event });
    },
    handleClose: () => {
      send({ type: "editorClosed" });
    },
    handleSubmit: () => {
      send({ type: "submitClicked", requestId: generateUUID() });
    },
    handleDelete: () => {
      send({ type: "deleteClicked", requestId: generateUUID() });
    },
  };
}

export type TimeEntryEditor = ReturnType<typeof useTimeEntryEditor>;
