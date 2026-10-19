import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import { useToastManager } from "@recount/ui/toast";
import type { EffectActor } from "@xstate/effect";
import { Cause, Exit, ManagedRuntime } from "effect";
import type { Layer, DateTime } from "effect";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useState,
  useSyncExternalStore,
} from "react";
import { initialTransition } from "xstate";

import { timeEntryEditorLayer } from "./composition.ts";
import { TimeEntryEditorActor } from "./time-entry-editor-actor.ts";
import {
  selectTimeEntryEditorView,
  timeEntryEditorMachine,
} from "./time-entry-editor-machine.ts";
import type {
  CalendarGesturePress,
  TimeEntryFieldChange,
  TimeEntryEditorMessage,
} from "./time-entry-editor-machine.ts";
import type { TimeEntryEditorOperations } from "./time-entry-editor-operations.ts";
import type { TimeEntryFormValues } from "./time-entry-editor-state.ts";

const [initialSnapshot] = initialTransition(timeEntryEditorMachine);

/** The page owns an Effect scope; React subscribes to its actor without a form store. */
export function useTimeEntryEditor(
  operations: Layer.Layer<TimeEntryEditorOperations>
) {
  const toast = useToastManager();

  const reportWriteFailure = useEffectEvent((kind: "save" | "delete") => {
    toast.add({
      type: "error",
      title:
        kind === "save"
          ? "Couldn't save time entry"
          : "Couldn't delete time entry",
    });
  });

  const [actor, setActor] = useState<EffectActor<
    typeof timeEntryEditorMachine
  > | null>(null);

  const [failure, setFailure] = useState<Cause.Cause<never> | null>(null);

  useEffect(() => {
    let isMounted = true;

    const runtime = ManagedRuntime.make(
      timeEntryEditorLayer(operations, reportWriteFailure)
    );

    async function start() {
      const exit = await runtime.runPromiseExit(TimeEntryEditorActor);

      if (!isMounted) {
        return;
      }

      if (Exit.isSuccess(exit)) {
        setActor(exit.value);
      } else {
        setFailure(exit.cause);
      }
    }

    void start();

    return () => {
      isMounted = false;
      void runtime.dispose();
    };
  }, [operations]);

  const subscribe = useCallback(
    (notify: () => void) => {
      const subscription = actor?.subscribe({
        next: notify,
        error: notify,
        complete: notify,
      });

      return () => subscription?.unsubscribe();
    },
    [actor]
  );

  const getSnapshot = useCallback(
    () => actor?.getSnapshot() ?? initialSnapshot,
    [actor]
  );

  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => initialSnapshot
  );

  if (failure) {
    throw Cause.squash(failure);
  }

  if (snapshot.status === "error") {
    throw snapshot.error;
  }

  function send(message: TimeEntryEditorMessage) {
    actor?.send(message);
  }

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
    const current = actor?.getSnapshot();

    if (
      !current ||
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
    isReady: actor !== null && snapshot.status === "active",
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
