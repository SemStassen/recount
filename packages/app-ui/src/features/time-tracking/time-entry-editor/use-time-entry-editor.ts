import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic, useStore } from "@tanstack/react-form";
import { DateTime, Duration, Exit, Schema } from "effect";
import { useState } from "react";

import {
  createTimeEntryMutation,
  deleteTimeEntryMutation,
  updateTimeEntryMutation,
} from "#atoms/time-tracking.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { zonedDayBounds } from "#lib/utils/date-time.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const timeEntryFieldsSchema = Schema.Struct({
  startedAt: Schema.DateTimeUtcFromMillis,
  stoppedAt: Schema.DateTimeUtcFromMillis,
  projectId: CompletedTimeEntry.fields.projectId,
  activityId: CompletedTimeEntry.fields.activityId,
});

export type TimeEntryFormValues = typeof timeEntryFieldsSchema.Encoded;

export interface TimeEntryEditorSelection {
  readonly id: TimeEntryId;
  readonly entry: CompletedTimeEntry | null;
  readonly zone: DateTime.TimeZone;
  readonly initialValues: TimeEntryFormValues;
}

export interface TimeEntryPreview {
  readonly id: TimeEntryId;
  readonly startedAt: DateTime.Utc;
  readonly stoppedAt: DateTime.Utc;
  readonly projectId: string | null;
}

export interface TimeEntryInterval {
  readonly startedAt: DateTime.Utc;
  readonly stoppedAt: DateTime.Utc;
}

export const emptyTimeEntryFormValues: TimeEntryFormValues = {
  startedAt: 0,
  stoppedAt: 0,
  projectId: null,
  activityId: null,
};

/** One page-local form owns every editable value; selection retains its opening baseline. */
export function useTimeEntryEditor() {
  const [selection, setSelection] = useState<TimeEntryEditorSelection | null>(
    null
  );

  // Each write RPC shares one mutation atom, so a second write would interrupt a pending one.
  const [isWriting, setIsWriting] = useState(false);

  const toast = useToastManager();

  const createEntry = useWorkspaceAtomSet(createTimeEntryMutation, {
    mode: "promiseExit",
  });

  const updateEntry = useWorkspaceAtomSet(updateTimeEntryMutation, {
    mode: "promiseExit",
  });

  const deleteEntry = useWorkspaceAtomSet(deleteTimeEntryMutation, {
    mode: "promiseExit",
  });

  function handleClose() {
    setSelection(null);
  }

  const form = useAppForm({
    formId: "time-entry",
    defaultValues: selection?.initialValues ?? emptyTimeEntryFormValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(timeEntryFieldsSchema),
    },
    onSubmit: async ({ value }) => {
      if (!selection) {
        return;
      }

      const input = await appRuntime.runPromise(
        Schema.decodeEffect(timeEntryFieldsSchema)(value)
      );

      const patch = selection.entry
        ? changedValues(selection.entry, input)
        : {};

      if (selection.entry && Object.keys(patch).length === 0) {
        handleClose();

        return;
      }

      setIsWriting(true);

      const exit = await (
        selection.entry
          ? updateEntry({
              payload: {
                id: selection.id,
                patch,
              },
            })
          : createEntry({ payload: input })
      ).finally(() => {
        setIsWriting(false);
      });

      if (Exit.isSuccess(exit)) {
        setSelection((current) => (current === selection ? null : current));
      } else {
        toast.add({ type: "error", title: "Couldn't save time entry" });
      }
    },
  });

  // Subscribe to primitives only, so unrelated form state does not re-render the calendar.
  const startedAt = useStore(form.store, (state) => state.values.startedAt);
  const stoppedAt = useStore(form.store, (state) => state.values.stoppedAt);
  const projectId = useStore(form.store, (state) => state.values.projectId);

  const preview: TimeEntryPreview | null = selection
    ? {
        id: selection.id,
        startedAt: DateTime.makeUnsafe(startedAt),
        stoppedAt: DateTime.makeUnsafe(stoppedAt),
        projectId,
      }
    : null;

  function open(next: TimeEntryEditorSelection) {
    if (isWriting) {
      return;
    }

    form.reset(next.initialValues);
    setSelection(next);
  }

  function handleCreate(
    day: DateTime.Zoned,
    initialValues?: TimeEntryFormValues
  ) {
    const { start } = zonedDayBounds(day);
    open({
      id: TimeEntryId.make(generateUUID()),
      entry: null,
      zone: day.zone,
      initialValues: initialValues ?? {
        startedAt: start.epochMilliseconds,
        stoppedAt: DateTime.addDuration(start, Duration.minutes(15))
          .epochMilliseconds,
        projectId: null,
        activityId: null,
      },
    });
  }

  /** Opens a saved entry; a gesture may propose unsaved times. Patches compare against `entry`. */
  function handleEdit(
    entry: CompletedTimeEntry,
    zone: DateTime.TimeZone,
    interval: TimeEntryInterval = entry
  ) {
    if (selection?.id === entry.id) {
      return;
    }

    open({
      id: entry.id,
      entry,
      zone,
      initialValues: {
        startedAt: interval.startedAt.epochMilliseconds,
        stoppedAt: interval.stoppedAt.epochMilliseconds,
        projectId: entry.projectId,
        activityId: entry.activityId,
      },
    });
  }

  function handleIntervalChange(interval: TimeEntryInterval) {
    form.setFieldValue("startedAt", interval.startedAt.epochMilliseconds, {
      dontRunListeners: true,
    });
    form.setFieldValue("stoppedAt", interval.stoppedAt.epochMilliseconds, {
      dontRunListeners: true,
    });
  }

  async function handleDelete() {
    if (!selection?.entry || isWriting) {
      return;
    }

    setIsWriting(true);

    const exit = await deleteEntry({ payload: { id: selection.id } }).finally(
      () => {
        setIsWriting(false);
      }
    );

    if (Exit.isSuccess(exit)) {
      setSelection((current) => (current === selection ? null : current));
    } else {
      toast.add({ type: "error", title: "Couldn't delete time entry" });
    }
  }

  return {
    form,
    selection,
    preview,
    isWriting,
    handleCreate,
    handleEdit,
    handleClose,
    handleIntervalChange,
    handleDelete,
  };
}

export type TimeEntryEditor = ReturnType<typeof useTimeEntryEditor>;
