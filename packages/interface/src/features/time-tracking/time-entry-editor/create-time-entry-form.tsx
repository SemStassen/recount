import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { revalidateLogic } from "@tanstack/react-form";
import { DateTime, Duration, Exit, Schema } from "effect";

import { createTimeEntryMutation } from "#atoms/time-tracking.ts";
import { useWorkspaceAtomSet } from "#atoms/workspace-scope.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { appRuntime } from "#lib/services/runtime.ts";
import { zonedDayBounds } from "#lib/utils/date-time.ts";

import {
  timeEntryFieldsSchema,
  TimeEntryFormFields,
} from "./time-entry-form-fields.tsx";

interface CreateTimeEntryFormProps {
  readonly day: DateTime.Zoned;
  readonly initialValues?: typeof timeEntryFieldsSchema.Encoded;
}

export function CreateTimeEntryForm({
  day,
  initialValues,
}: CreateTimeEntryFormProps) {
  const createTimeEntry = useWorkspaceAtomSet(createTimeEntryMutation, {
    mode: "promiseExit",
  });

  const { start } = zonedDayBounds(day);

  const defaultValues: typeof timeEntryFieldsSchema.Encoded = initialValues ?? {
    startedAt: DateTime.toEpochMillis(start),
    stoppedAt: DateTime.toEpochMillis(
      DateTime.addDuration(start, Duration.minutes(15))
    ),
    projectId: null,
    activityId: null,
  };

  const form = useAppForm({
    formId: "create-time-entry",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(timeEntryFieldsSchema),
    },
    onSubmit: async ({ value }) => {
      // Only editable entry fields cross the server boundary.
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(timeEntryFieldsSchema)(value)
      );

      const exit = await createTimeEntry({ payload: input });

      Exit.match(exit, {
        onSuccess: () => {
          console.log("Create time entry success");
        },
        onFailure: () => {
          console.error("Create time entry failure");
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
            {isSubmitting ? "Creating…" : "Create time entry"}
          </Button>
        )}
      </form.Subscribe>
    </Form>
  );
}
