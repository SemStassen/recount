import type { CompletedTimeEntry } from "@recount/modules/time-tracking";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { revalidateLogic } from "@tanstack/react-form";
import { DateTime, Exit, Schema } from "effect";

import { updateTimeEntryMutation } from "#atoms/time-tracking.ts";
import { useWorkspaceAtomSet } from "#atoms/workspace-scope.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { appRuntime } from "#lib/services/runtime.ts";
import { changedValues } from "#lib/utils/changed-values.ts";

import {
  timeEntryFieldsSchema,
  TimeEntryFormFields,
} from "./time-entry-form-fields.tsx";

interface UpdateTimeEntryFormProps {
  readonly day: DateTime.Zoned;
  readonly timeEntry: CompletedTimeEntry;
}

export function UpdateTimeEntryForm({
  day,
  timeEntry,
}: UpdateTimeEntryFormProps) {
  const updateTimeEntry = useWorkspaceAtomSet(updateTimeEntryMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof timeEntryFieldsSchema.Encoded = {
    startedAt: DateTime.toEpochMillis(timeEntry.startedAt),
    stoppedAt: DateTime.toEpochMillis(timeEntry.stoppedAt),
    projectId: timeEntry.projectId,
    activityId: timeEntry.activityId,
  };

  const form = useAppForm({
    formId: "update-time-entry",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(timeEntryFieldsSchema),
    },
    onSubmit: async ({ value }) => {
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
        onSuccess: () => {
          console.log("Update time entry success");
        },
        onFailure: () => {
          console.error("Update time entry failure");
        },
      });
    },
  });

  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <TimeEntryFormFields form={form} selectedDayZoned={day} />
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Updating…" : "Update time entry"}
          </Button>
        )}
      </form.Subscribe>
    </Form>
  );
}
