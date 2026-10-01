import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { revalidateLogic } from "@tanstack/react-form";
import { DateTime, Duration, Exit, Schema } from "effect";

import { createTimeEntryMutation } from "#atoms/time-tracking.ts";
import { useWorkspaceAtomSet } from "#atoms/workspace-scope.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { selectedCalendarDayZonedAtom } from "#features/calendar/calendar-state.ts";
import { appRuntime } from "#lib/services/runtime.ts";
import { zonedDayBounds } from "#lib/utils/date-time.ts";

import {
  timeEntryFieldsSchema,
  TimeEntryFormFields,
} from "./time-entry-form-fields.tsx";

const TIME_STEP = Duration.minutes(15);

export function CreateTimeEntryForm() {
  const selectedDayZoned = useAtomValue(selectedCalendarDayZonedAtom);

  const createTimeEntry = useWorkspaceAtomSet(createTimeEntryMutation, {
    mode: "promiseExit",
  });

  const { start: startOfDayZoned, end: _endOfDayZoned } =
    zonedDayBounds(selectedDayZoned);

  const defaultValues: typeof timeEntryFieldsSchema.Encoded = {
    startedAt: DateTime.toEpochMillis(startOfDayZoned),
    stoppedAt: DateTime.toEpochMillis(
      DateTime.addDuration(startOfDayZoned, TIME_STEP)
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
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(timeEntryFieldsSchema)(value)
      );

      const exit = await createTimeEntry({
        payload: input,
      });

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
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <TimeEntryFormFields form={form} selectedDayZoned={selectedDayZoned} />
      <Button type="submit">Create time entry</Button>
    </Form>
  );
}
