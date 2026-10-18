import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { revalidateLogic } from "@tanstack/react-form";
import { DateTime, Duration, Exit, Schema } from "effect";
import { useRef } from "react";

import { createTimeEntryMutation } from "#atoms/time-tracking.ts";
import { useAppForm } from "#components/app-form.tsx";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
import { zonedDayBounds } from "#lib/utils/date-time.ts";
import { appRuntime } from "#runtime/runtime.ts";

import type { TimeEntryEditorInterval } from "./time-entry-editor-interval.ts";
import {
  timeEntryFieldsSchema,
  TimeEntryFormFields,
} from "./time-entry-form-fields.tsx";
import { timeEntryWritePendingAtom } from "./time-entry-write-state.ts";
import { useTimeEntryFormInterval } from "./use-time-entry-form-interval.ts";

interface CreateTimeEntryFormProps {
  readonly day: DateTime.Zoned;
  readonly onSuccess?: () => void;
  readonly interval?: TimeEntryEditorInterval | undefined;
  readonly onIntervalChange?: (interval: TimeEntryEditorInterval) => void;
  readonly initialValues?: typeof timeEntryFieldsSchema.Encoded | undefined;
}

export function CreateTimeEntryForm({
  day,
  initialValues,
  onSuccess,
  onIntervalChange,
  interval,
}: CreateTimeEntryFormProps) {
  const createTimeEntry = useWorkspaceAtomSet(createTimeEntryMutation, {
    mode: "promiseExit",
  });

  const isWriteBlocked = useWorkspaceAtomValue(timeEntryWritePendingAtom);
  const syncingInterval = useRef(false);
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
    listeners: {
      onChange: ({ formApi }) => {
        if (syncingInterval.current) {
          return;
        }

        onIntervalChange?.({
          startedAt: formApi.state.values.startedAt,
          stoppedAt: formApi.state.values.stoppedAt,
        });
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

      // Only editable entry fields cross the server boundary.
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(timeEntryFieldsSchema)(value)
      );

      const exit = await createTimeEntry({ payload: input });

      Exit.match(exit, {
        onSuccess: () => {
          onSuccess?.();
        },
        onFailure: () => {
          console.error("Create time entry failure");
        },
      });
    },
  });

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
              {isSubmitting ? "Creating…" : "Create time entry"}
            </Button>
          </>
        )}
      </form.Subscribe>
    </Form>
  );
}
