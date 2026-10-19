import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import { revalidateLogic } from "@tanstack/react-form";
import { DateTime, Schema } from "effect";
import { useState } from "react";

import { useAppForm } from "#components/app-form.tsx";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";

import type { TimeEntryInterval } from "../time-entry-interval.ts";
import { getNewTimeEntryInterval } from "./new-time-entry-interval.ts";
import {
  emptyTimeEntryFormValues,
  timeEntryFieldsSchema,
} from "./time-entry-form-schema.ts";
import type { TimeEntryFormValues } from "./time-entry-form-schema.ts";
import { useTimeEntryWrites } from "./use-time-entry-writes.ts";

export interface TimeEntryEditorSelection {
  readonly id: TimeEntryId;
  readonly entry: CompletedTimeEntry | null;
  readonly zone: DateTime.TimeZone;
  readonly initialValues: TimeEntryFormValues;
}

/** Reads the form's state without `setState`; `useStore` accepts it as a source. */
export interface TimeEntryDraftState {
  readonly get: () => { readonly values: TimeEntryFormValues };
  readonly subscribe: (
    listener: (state: { readonly values: TimeEntryFormValues }) => void
  ) => {
    readonly unsubscribe: () => void;
  };
}

/** One page-local form owns every editable value; selection retains its opening baseline. */
export function useTimeEntryEditor() {
  const [selection, setSelection] = useState<TimeEntryEditorSelection | null>(
    null
  );

  const writes = useTimeEntryWrites();

  function handleClose() {
    setSelection(null);
  }

  /** Closes the panel unless another item was opened while the write was in flight. */
  function closeIfStillOpen(written: TimeEntryEditorSelection) {
    setSelection((current) => (current === written ? null : current));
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

      if (!selection.entry) {
        if (await writes.create(input)) {
          closeIfStillOpen(selection);
        }

        return;
      }

      const patch = changedValues(selection.entry, input);

      if (Object.keys(patch).length === 0) {
        handleClose();

        return;
      }

      if (await writes.update(selection.id, patch)) {
        closeIfStillOpen(selection);
      }
    },
  });

  function open(next: TimeEntryEditorSelection) {
    if (writes.isWriting) {
      return;
    }

    form.reset(next.initialValues);
    setSelection(next);
  }

  /** Opens a new entry on `day`, filling the gap after its last recorded entry. */
  function handleCreate(
    day: DateTime.Zoned,
    timeEntries: ReadonlyArray<TimeEntryInterval>
  ) {
    const { startedAt, stoppedAt } = getNewTimeEntryInterval(
      day,
      DateTime.nowUnsafe(),
      timeEntries
    );

    handleCreateFrom(day.zone, {
      startedAt: startedAt.epochMilliseconds,
      stoppedAt: stoppedAt.epochMilliseconds,
      projectId: null,
      activityId: null,
    });
  }

  /** Opens a new entry seeded with values, such as a gesture's interval or a Work Suggestion. */
  function handleCreateFrom(
    zone: DateTime.TimeZone,
    initialValues: TimeEntryFormValues
  ) {
    open({
      id: TimeEntryId.make(generateUUID()),
      entry: null,
      zone,
      initialValues,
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
    if (!selection?.entry || writes.isWriting) {
      return;
    }

    if (await writes.remove(selection.id)) {
      closeIfStillOpen(selection);
    }
  }

  /** Read-only form state, for draft subscribers that must not edit or submit. */
  const draftState: TimeEntryDraftState = form.store;

  return {
    form,
    draftState,
    selection,
    isWriting: writes.isWriting,
    handleCreate,
    handleCreateFrom,
    handleEdit,
    handleClose,
    handleIntervalChange,
    handleDelete,
  };
}

export type TimeEntryEditor = ReturnType<typeof useTimeEntryEditor>;
