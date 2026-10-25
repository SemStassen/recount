import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import type { ActivityId, ProjectId } from "@recount/kernel";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import { revalidateLogic } from "@tanstack/react-form";
import { DateTime, Option, Schema } from "effect";
import { useState } from "react";

import { useAppForm } from "#components/app-form.tsx";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { splitInstant } from "../time-entry-interval.ts";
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
  /** Runs once a new draft is saved, such as to mark its Work Suggestion accepted. */
  readonly onCreated?: ((entry: CompletedTimeEntry) => void) | undefined;
}

/** What a new draft starts from: a gesture's interval, or a Work Suggestion with its classifications. */
export interface NewTimeEntryDraft extends TimeEntryInterval {
  readonly projectId: ProjectId | null;
  readonly activityId: ActivityId | null;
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

/**
 * One page-local form owns every editable value; selection retains its opening baseline.
 * Callers speak intervals and new drafts; only the panel's fields edit `form` directly.
 */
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
    // Must match the values `open` resets to: an untouched form adopts any new defaults on render.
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
        const created = await writes.create(input);

        if (Option.isSome(created)) {
          selection.onCreated?.(created.value);
          closeIfStillOpen(selection);
        }

        return;
      }

      const patch = changedValues(selection.entry, input);

      if (Object.keys(patch).length === 0) {
        handleClose();

        return;
      }

      if (Option.isSome(await writes.update(selection.id, patch))) {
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
    handleCreateFrom(day.zone, {
      ...getNewTimeEntryInterval(day, DateTime.nowUnsafe(), timeEntries),
      projectId: null,
      activityId: null,
    });
  }

  /** Opens a new entry from a gesture's interval or a Work Suggestion. */
  function handleCreateFrom(
    zone: DateTime.TimeZone,
    draft: NewTimeEntryDraft,
    onCreated?: TimeEntryEditorSelection["onCreated"]
  ) {
    open({
      id: TimeEntryId.make(generateUUID()),
      entry: null,
      zone,
      onCreated,
      initialValues: Schema.encodeSync(timeEntryFieldsSchema)({
        startedAt: draft.startedAt,
        stoppedAt: draft.stoppedAt,
        projectId: draft.projectId,
        activityId: draft.activityId,
      }),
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
      initialValues: Schema.encodeSync(timeEntryFieldsSchema)({
        startedAt: interval.startedAt,
        stoppedAt: interval.stoppedAt,
        projectId: entry.projectId,
        activityId: entry.activityId,
      }),
    });
  }

  /** Moves the open draft's times without touching its other unsaved values. */
  function handleIntervalChange(interval: TimeEntryInterval) {
    form.setFieldValue(
      "startedAt",
      Schema.encodeSync(timeEntryFieldsSchema.fields.startedAt)(
        interval.startedAt
      ),
      { dontRunListeners: true }
    );
    form.setFieldValue(
      "stoppedAt",
      Schema.encodeSync(timeEntryFieldsSchema.fields.stoppedAt)(
        interval.stoppedAt
      ),
      { dontRunListeners: true }
    );
  }

  /** Creates or updates the open draft; the panel closes when the write lands. */
  async function handleSave() {
    await form.handleSubmit();
  }

  async function handleDelete() {
    if (!selection?.entry || writes.isWriting) {
      return;
    }

    if (Option.isSome(await writes.remove(selection.id))) {
      closeIfStillOpen(selection);
    }
  }

  /** Splits a saved entry in the middle, then opens the second part to give it its own Project. */
  async function handleSplit(
    entry: CompletedTimeEntry,
    zone: DateTime.TimeZone
  ) {
    const at = splitInstant(
      entry.startedAt.epochMilliseconds,
      entry.stoppedAt.epochMilliseconds
    );

    if (at === null || writes.isWriting) {
      return;
    }

    const parts = await writes.split(entry.id, DateTime.makeUnsafe(at));

    if (Option.isSome(parts)) {
      handleClose();
      handleEdit(parts.value[1], zone);
    }
  }

  /** Merges a saved entry with the next one; the earlier entry keeps its fields. */
  async function handleMerge(
    entry: CompletedTimeEntry,
    next: CompletedTimeEntry
  ) {
    if (writes.isWriting) {
      return;
    }

    if (Option.isSome(await writes.merge(entry, next))) {
      setSelection((current) =>
        current?.id === entry.id || current?.id === next.id ? null : current
      );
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
    handleIntervalChange,
    handleSave,
    handleClose,
    handleDelete,
    handleSplit,
    handleMerge,
  };
}

export type TimeEntryEditor = ReturnType<typeof useTimeEntryEditor>;
