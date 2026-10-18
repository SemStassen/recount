import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { revalidateLogic } from "@tanstack/react-form";
import { DateTime, Exit, Schema } from "effect";
import { useEffect, useEffectEvent, useRef } from "react";

import { updateTimeEntryMutation } from "#atoms/time-tracking.ts";
import { useAppForm } from "#components/app-form.tsx";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";

import type { TimeEntryEditorInterval } from "./time-entry-editor-interval.ts";
import { refreshTimeEntryAssignments } from "./time-entry-form-assignments.ts";
import {
  timeEntryFieldsSchema,
  TimeEntryFormFields,
} from "./time-entry-form-fields.tsx";
import { timeEntryWritePendingAtom } from "./time-entry-write-state.ts";
import { useTimeEntryFormInterval } from "./use-time-entry-form-interval.ts";

interface UpdateTimeEntryFormProps {
  readonly day: DateTime.Zoned;
  readonly timeEntry: CompletedTimeEntry;
  readonly interval?: TimeEntryEditorInterval | undefined;
  readonly onIntervalChange?: (interval: TimeEntryEditorInterval) => void;
  readonly onSuccess?: (entry: CompletedTimeEntry) => void;
}

export function UpdateTimeEntryForm({
  day,
  timeEntry,
  interval,
  onIntervalChange,
  onSuccess,
}: UpdateTimeEntryFormProps) {
  const updateTimeEntry = useWorkspaceAtomSet(updateTimeEntryMutation, {
    mode: "promiseExit",
  });

  const isWriteBlocked = useWorkspaceAtomValue(timeEntryWritePendingAtom);
  const syncingInterval = useRef(false);
  const assignmentBaseline = useRef(timeEntry);

  const defaultValues: typeof timeEntryFieldsSchema.Encoded = {
    startedAt: DateTime.toEpochMillis(timeEntry.startedAt),
    stoppedAt: DateTime.toEpochMillis(timeEntry.stoppedAt),
    projectId: timeEntry.projectId,
    activityId: timeEntry.activityId,
  };

  const form = useAppForm({
    formId: "update-time-entry",
    defaultValues,
    listeners: {
      onChange: ({ formApi }) => {
        if (!syncingInterval.current) {
          onIntervalChange?.({
            startedAt: formApi.state.values.startedAt,
            stoppedAt: formApi.state.values.stoppedAt,
          });
        }
      },
    },
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(timeEntryFieldsSchema),
    },
    onSubmit: async ({ value }) => {
      if (isWriteBlocked) {
        return;
      }

      const input = await appRuntime.runPromise(
        Schema.decodeEffect(timeEntryFieldsSchema)(value)
      );

      const patch = changedValues(timeEntry, input);

      if (Object.keys(patch).length === 0) {
        return;
      }

      const exit = await updateTimeEntry({
        payload: { id: timeEntry.id, patch },
      });

      Exit.match(exit, {
        onSuccess: (entry) => {
          onSuccess?.(entry);
        },
        onFailure: () => {
          console.error("Update time entry failure");
        },
      });
    },
  });

  const refreshAssignments = useEffectEvent((latest: CompletedTimeEntry) => {
    const assignments = refreshTimeEntryAssignments(
      form.state.values,
      assignmentBaseline.current,
      latest
    );

    syncingInterval.current = true;

    try {
      if (form.state.values.projectId !== assignments.projectId) {
        form.setFieldValue("projectId", assignments.projectId);
      }

      if (form.state.values.activityId !== assignments.activityId) {
        form.setFieldValue("activityId", assignments.activityId);
      }

      assignmentBaseline.current = latest;
    } finally {
      syncingInterval.current = false;
    }
  });

  useEffect(() => {
    refreshAssignments(timeEntry);
  }, [timeEntry]);

  useTimeEntryFormInterval(form, interval, (isSyncing) => {
    syncingInterval.current = isSyncing;
  });

  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <>
            <TimeEntryFormFields
              form={form}
              selectedDayZoned={day}
              disabled={isSubmitting || isWriteBlocked}
            />
            <Button type="submit" disabled={isSubmitting || isWriteBlocked}>
              {isSubmitting ? "Updating…" : "Update time entry"}
            </Button>
          </>
        )}
      </form.Subscribe>
    </Form>
  );
}
