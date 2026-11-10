import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import type { ActivityId, ProjectId } from "@recount/kernel";
import { generateUuid, TimeEntryId } from "@recount/kernel";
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
  TimeEntryFields,
} from "./time-entry-form-schema.ts";
import type { TimeEntryFormValues } from "./time-entry-form-schema.ts";
import { useTimeEntryWrites } from "./use-time-entry-writes.ts";

/** A new draft, which a Work Suggestion can open, or a saved entry being edited. */
export type TimeEntryEditorSelection = {
  readonly id: TimeEntryId;
  readonly zone: DateTime.TimeZone;
  readonly initialValues: TimeEntryFormValues;
} & (
  | {
      readonly kind: "new";
      readonly suggestion: SuggestionDraftSteps | null;
    }
  | { readonly kind: "edit"; readonly entry: CompletedTimeEntry }
);

/**
 * A draft opened from a Work Suggestion. Save accepts the suggestion. The user can also dismiss it.
 */
interface SuggestionDraftSteps {
  readonly onAccepted: () => void;
  readonly dismiss: () => Promise<void>;
}

/** What a new draft starts from: a gesture's interval, or a Work Suggestion with its classifications. */
export interface NewTimeEntryDraft extends TimeEntryInterval {
  readonly projectId: ProjectId | null;
  readonly activityId: ActivityId | null;
}

/** Reads the form's state without `setState`; `useStore` accepts it as a source. */
interface TimeEntryDraftState {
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
      onDynamic: Schema.toStandardSchemaV1(TimeEntryFields),
    },
    onSubmit: async ({ value }) => {
      if (!selection) {
        return;
      }

      const input = await appRuntime.runPromise(
        Schema.decodeEffect(TimeEntryFields)(value)
      );

      if (selection.kind === "new") {
        if (await writes.create(input)) {
          selection.suggestion?.onAccepted();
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
    suggestion: SuggestionDraftSteps | null = null
  ) {
    open({
      kind: "new",
      id: TimeEntryId.make(generateUuid()),
      zone,
      suggestion,
      initialValues: Schema.encodeSync(TimeEntryFields)({
        startedAt: draft.startedAt,
        stoppedAt: draft.stoppedAt,
        projectId: draft.projectId,
        activityId: draft.activityId,
        notes: "",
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
      kind: "edit",
      id: entry.id,
      entry,
      zone,
      initialValues: Schema.encodeSync(TimeEntryFields)({
        startedAt: interval.startedAt,
        stoppedAt: interval.stoppedAt,
        projectId: entry.projectId,
        activityId: entry.activityId,
        notes: entry.notes,
      }),
    });
  }

  /** Moves the open draft's times without touching its other unsaved values. */
  function handleIntervalChange(interval: TimeEntryInterval) {
    form.setFieldValue(
      "startedAt",
      Schema.encodeSync(TimeEntryFields.fields.startedAt)(interval.startedAt),
      { dontRunListeners: true }
    );
    form.setFieldValue(
      "stoppedAt",
      Schema.encodeSync(TimeEntryFields.fields.stoppedAt)(interval.stoppedAt),
      { dontRunListeners: true }
    );
  }

  /** Deletes the open saved entry; the panel closes when the write lands. */
  async function handleDelete() {
    if (selection?.kind !== "edit" || writes.isWriting) {
      return;
    }

    if (await writes.remove(selection.id)) {
      closeIfStillOpen(selection);
    }
  }

  async function handleDismissSuggestion() {
    if (selection?.kind !== "new" || selection.suggestion === null) {
      return;
    }

    await selection.suggestion.dismiss();
    closeIfStillOpen(selection);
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
    handleClose,
    handleDelete,
    handleDismissSuggestion,
  };
}

export type TimeEntryEditor = ReturnType<typeof useTimeEntryEditor>;
