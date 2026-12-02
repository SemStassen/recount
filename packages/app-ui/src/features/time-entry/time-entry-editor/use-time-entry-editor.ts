import type { TimeEntry } from "@recount/domain/time-entry";
import type { TimeRange } from "@recount/kernel";
import { generateUuid, TimeEntryId } from "@recount/kernel";
import { useSelector } from "@tanstack/react-form";
import { DateTime, Effect, Exit } from "effect";
import { useState } from "react";

import { useWorkspaceForm } from "#components/app-form.tsx";
import { useWorkspaceRunner } from "#runtime/use-runner.ts";
import { changedValues } from "#utils/changed-values.ts";

import { getNewTimeEntryInterval } from "./get-new-time-entry-interval.ts";
import {
  emptyTimeEntryFormValues,
  TimeEntryForm,
} from "./time-entry-form-schema.ts";
import type { TimeEntryFormValues } from "./time-entry-form-schema.ts";
import { useTimeEntryWrites } from "./use-time-entry-writes.ts";

/**
 * A draft opened from a Work Suggestion. Save accepts the suggestion. The user can also dismiss it.
 */
interface SuggestionDraftSteps {
  readonly onAccepted: () => void;
  readonly dismiss: () => Promise<void>;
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

export type NewTimeEntryDraft = Pick<
  TimeEntry,
  "interval" | "projectId" | "activityId"
>;

export type TimeEntryEditorSelection = {
  readonly id: TimeEntryId;
  readonly zone: DateTime.TimeZone;
  readonly initialValues: TimeEntryFormValues;
} & (
  | {
      readonly kind: "new";
      readonly suggestion: SuggestionDraftSteps | null;
    }
  | { readonly kind: "edit"; readonly entry: TimeEntry }
);

/**
 * One page-local form owns every editable value; selection retains its opening baseline.
 * Callers speak intervals and new drafts; only the panel's fields edit `form` directly.
 */
export function useTimeEntryEditor() {
  const [selection, setSelection] = useState<TimeEntryEditorSelection | null>(
    null
  );

  const writes = useTimeEntryWrites();
  const [runDelete, isDeletePending] = useWorkspaceRunner();

  function handleClose() {
    setSelection(null);
  }

  /** Closes the panel unless another item was opened while the write was in flight. */
  function closeIfStillOpen(written: TimeEntryEditorSelection) {
    setSelection((current) => (current === written ? null : current));
  }

  const form = useWorkspaceForm({
    formId: "time-entry",
    schema: TimeEntryForm,
    // Must match the values `open` resets to: an untouched form adopts any new defaults on render.
    defaultValues: selection?.initialValues ?? emptyTimeEntryFormValues,
    onSubmit: ({ value }) => {
      if (!selection) {
        return Effect.void;
      }

      if (selection.kind === "new") {
        return writes.create(value);
      }

      const patch = changedValues(selection.entry, value);

      if (Object.keys(patch).length === 0) {
        return Effect.void;
      }

      return writes.update(selection.id, patch);
    },
    onSuccess: () => {
      if (!selection) {
        return;
      }

      if (selection.kind === "new") {
        selection.suggestion?.onAccepted();
      }

      closeIfStillOpen(selection);
    },
  });

  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const isWritePending = isSubmitting || isDeletePending;

  function open(next: TimeEntryEditorSelection) {
    if (isWritePending) {
      return;
    }

    form.reset(next.initialValues);
    setSelection(next);
  }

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
      initialValues: { ...draft, notes: "" },
    });
  }

  /** Opens a new entry on `day`, filling the gap after its last recorded entry. */
  function handleCreate(
    day: DateTime.Zoned,
    timeEntries: ReadonlyArray<TimeEntry>
  ) {
    handleCreateFrom(day.zone, {
      interval: getNewTimeEntryInterval(
        day,
        DateTime.nowUnsafe(),
        timeEntries.map(({ interval }) => interval)
      ),
      projectId: null,
      activityId: null,
    });
  }

  /** Opens a saved entry; a gesture may propose unsaved times. Patches compare against `entry`. */
  function handleEdit(
    entry: TimeEntry,
    zone: DateTime.TimeZone,
    interval: TimeRange = entry.interval
  ) {
    if (selection?.id === entry.id) {
      return;
    }

    open({
      kind: "edit",
      id: entry.id,
      entry,
      zone,
      initialValues: {
        interval,
        projectId: entry.projectId,
        activityId: entry.activityId,
        notes: entry.notes,
      },
    });
  }

  function handleIntervalChange(interval: TimeRange) {
    form.setFieldValue("interval", interval, { dontRunListeners: true });
  }

  /** Deletes the open saved entry; the panel closes when the write lands. */
  async function handleDelete() {
    if (selection?.kind !== "edit" || isWritePending) {
      return;
    }

    const written = selection;

    const exit = await runDelete(writes.delete(written.id));

    if (Exit.isSuccess(exit)) {
      closeIfStillOpen(written);
    }
  }

  async function handleDismissSuggestion() {
    if (selection?.kind !== "new" || selection.suggestion === null) {
      return;
    }

    await selection.suggestion.dismiss();
    closeIfStillOpen(selection);
  }

  const draftState: TimeEntryDraftState = form.store;

  return {
    form,
    draftState,
    selection,
    isWritePending,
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
