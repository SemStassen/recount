import { CompletedTimeEntry } from "@recount/modules/time-tracking";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/styles.stylex";
import { colorVars, spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Duration, Schema } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";
import { useRef } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomValue } from "#atoms/workspace-scope.tsx";
import { withForm } from "#components/app-form.tsx";
import {
  formatDuration,
  formatTimeWithMinutes,
} from "#lib/utils/date-time-format.ts";
import {
  instantsEvery,
  zonedDayBounds,
  zonedFromMillis,
} from "#lib/utils/date-time.ts";

const TIME_STEP = Duration.minutes(15);

const STOP_CHOICES_WINDOW = Duration.hours(24);

export const timeEntryFieldsSchema = Schema.Struct({
  startedAt: Schema.DateTimeUtcFromMillis,
  stoppedAt: Schema.DateTimeUtcFromMillis,
  projectId: CompletedTimeEntry.fields.projectId,
  activityId: CompletedTimeEntry.fields.activityId,
});

const defaultValues: typeof timeEntryFieldsSchema.Encoded = {
  startedAt: 0,
  stoppedAt: 0,
  projectId: null,
  activityId: null,
};

export const TimeEntryFormFields = withForm({
  defaultValues,
  props: {
    selectedDayZoned: DateTime.setZone(
      DateTime.nowUnsafe(),
      DateTime.zoneMakeLocal()
    ),
  },
  // eslint-disable-next-line eslint/func-name-matching -- Named for React DevTools.
  render: function Render({ form, selectedDayZoned }) {
    const projects = useWorkspaceAtomValue(listProjectsQuery).pipe(
      AsyncResult.getOrElse(() => [])
    );

    const activities = useWorkspaceAtomValue(listActivitiesQuery).pipe(
      AsyncResult.getOrElse(() => [])
    );

    const previousStartedAtMillis = useRef(form.state.values.startedAt);

    const { start: startOfDayZoned, end: endOfDayZoned } =
      zonedDayBounds(selectedDayZoned);

    return (
      <div {...stylex.props(styles.root)}>
        <div {...stylex.props(styles.timeProperties)}>
          <form.AppField
            name="startedAt"
            listeners={{
              onChange: ({ value }) => {
                const durationMillis =
                  form.state.values.stoppedAt - previousStartedAtMillis.current;

                previousStartedAtMillis.current = value;
                form.setFieldValue("stoppedAt", value + durationMillis);
              },
            }}
            children={(field) => (
              <field.Combobox
                field={{
                  xstyle: styles.timePropertiesField,
                }}
                label={{
                  children: "Started at",
                  xstyle: a11yStyles.visuallyHidden,
                }}
                combobox={{
                  items: [
                    {
                      label: formatTimeWithMinutes(
                        zonedFromMillis(
                          field.state.value,
                          selectedDayZoned.zone
                        )
                      ),
                      value: field.state.value,
                    },
                    ...instantsEvery(startOfDayZoned, endOfDayZoned, TIME_STEP)
                      .filter(
                        (time) =>
                          DateTime.toEpochMillis(time) !== field.state.value
                      )
                      .map((time) => ({
                        label: formatTimeWithMinutes(time),
                        value: DateTime.toEpochMillis(time),
                      })),
                  ],
                }}
                trigger={{
                  xstyle: styles.timePropertiesTrigger,
                  render: ({ children, ...props }) => (
                    <button type="button" {...props}>
                      <Icons.Clock />
                      {children}
                    </button>
                  ),
                }}
              />
            )}
          />
          <form.Subscribe selector={(state) => state.values.startedAt}>
            {(selectedStartedAtMillis) => {
              const selectedStartedAtZoned = zonedFromMillis(
                selectedStartedAtMillis,
                selectedDayZoned.zone
              );

              const firstStoppedAt = DateTime.addDuration(
                selectedStartedAtZoned,
                TIME_STEP
              );

              return (
                <form.AppField
                  name="stoppedAt"
                  children={(field) => (
                    <field.Combobox
                      field={{
                        xstyle: styles.timePropertiesField,
                      }}
                      label={{
                        children: "Stopped at",
                        xstyle: a11yStyles.visuallyHidden,
                      }}
                      combobox={{
                        items: [
                          {
                            label: formatTimeWithMinutes(
                              zonedFromMillis(
                                field.state.value,
                                selectedDayZoned.zone
                              )
                            ),
                            value: field.state.value,
                          },
                          ...instantsEvery(
                            firstStoppedAt,
                            DateTime.addDuration(
                              selectedStartedAtZoned,
                              STOP_CHOICES_WINDOW
                            ),
                            TIME_STEP
                          )
                            .filter(
                              (time) =>
                                DateTime.toEpochMillis(time) !==
                                field.state.value
                            )
                            .map((time) => ({
                              label: (
                                <div {...stylex.props(styles.stoppedAtLabel)}>
                                  <span
                                    {...stylex.props(styles.stoppedAtLabelTime)}
                                  >
                                    {formatTimeWithMinutes(time)}
                                  </span>
                                  <span
                                    {...stylex.props(
                                      styles.stoppedAtLabelDuration
                                    )}
                                  >
                                    {formatDuration(
                                      selectedStartedAtZoned,
                                      time
                                    )}
                                  </span>
                                </div>
                              ),
                              value: DateTime.toEpochMillis(time),
                            })),
                        ],
                        itemToStringLabel: (item) =>
                          formatTimeWithMinutes(
                            zonedFromMillis(item.value, selectedDayZoned.zone)
                          ),
                      }}
                      trigger={{
                        xstyle: styles.timePropertiesTrigger,
                        render: ({ children, ...props }) => (
                          <button type="button" {...props}>
                            <Icons.ArrowRight />
                            {children}
                          </button>
                        ),
                      }}
                    />
                  )}
                />
              );
            }}
          </form.Subscribe>
        </div>
        <form.AppField
          name="projectId"
          children={(field) => (
            <field.Combobox
              label={{
                children: "Project",
                xstyle: a11yStyles.visuallyHidden,
              }}
              combobox={{
                items: [
                  { label: "No project", value: null },
                  ...projects.map((project) => ({
                    label: project.name,
                    value: project.id,
                  })),
                ],
              }}
            />
          )}
        />
        <form.AppField
          name="activityId"
          children={(field) => (
            <field.Combobox
              label={{
                children: "Activity",
                xstyle: a11yStyles.visuallyHidden,
              }}
              combobox={{
                items: [
                  { label: "No activity", value: null },
                  ...activities.map((activity) => ({
                    label: activity.name,
                    value: activity.id,
                  })),
                ],
              }}
            />
          )}
        />
      </div>
    );
  },
});

const styles = stylex.create({
  root: {
    gap: spacingVars[2],
    display: "flex",
    flexDirection: "column",
  },
  timeProperties: {
    gap: spacingVars[2],
    display: "flex",
  },
  timePropertiesField: {
    flex: 1,
  },
  timePropertiesTrigger: {
    justifyContent: "start",
  },
  stoppedAtLabel: {
    gap: spacingVars[1],
    display: "flex",
  },
  stoppedAtLabelTime: {
    color: colorVars.foreground,
  },
  stoppedAtLabelDuration: {
    color: colorVars.mutedForeground,
  },
});
