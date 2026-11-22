import {
  canAssignActivity,
  canAssignProject,
} from "@recount/domain/time-entry";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useSelector } from "@tanstack/react-form";
import { DateTime, Duration } from "effect";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { withForm } from "#components/app-form.tsx";
import { noProjectOption, projectOption } from "#components/picker-options.tsx";
import { useTimeFormat } from "#hooks/use-time-format.ts";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";
import { formatDuration } from "#lib/date-time-format.ts";
import {
  instantsEvery,
  zonedDayBounds,
  zonedFromMillis,
} from "#lib/date-time.ts";
import {
  clockTimesAfter,
  clockTimesOnDay,
  timesAfterDuration,
} from "#utils/time-text.ts";

import { timeEntryStep } from "../time-entry-step.ts";
import { emptyTimeEntryFormValues } from "./time-entry-form-schema.ts";

const stopChoicesWindow = Duration.hours(24);

/** Types the `zone` prop as any zone. A literal infers only `Named`, and the lint removes widening casts. */
function anyZone(): DateTime.TimeZone {
  return DateTime.zoneMakeLocal();
}

const styles = stylex.create({
  root: {
    gap: $spacing[2],
    display: "flex",
    flexDirection: "column",
  },
  timeProperties: {
    gap: $spacing[2],
    display: "flex",
  },
  timePropertiesField: {
    flex: "1",
  },
  timePropertiesTrigger: {
    justifyContent: "start",
  },
  stoppedAtLabel: {
    gap: $spacing[1],
    display: "flex",
  },
  stoppedAtLabelTime: {
    color: $color.foreground,
  },
  stoppedAtLabelDuration: {
    color: $color.mutedForeground,
  },
});

export const TimeEntryFormFields = withForm({
  defaultValues: emptyTimeEntryFormValues,
  props: { zone: anyZone() },
  // oxlint-disable-next-line eslint/func-name-matching -- Named for React DevTools.
  render: function Render({ form, zone }) {
    const projects = useWorkspaceAtomSuspense(listProjectsQuery);

    const activities = useWorkspaceAtomSuspense(listActivitiesQuery);

    const timeFormat = useTimeFormat();

    const startedAt = useSelector(
      form.store,
      (state) => state.values.interval.startedAt
    );

    // Both fields hold epoch milliseconds. Only the start needs a zone, because both pickers build
    // their options from its day and time. The duration is elapsed time, so it needs none.
    const start = zonedFromMillis(startedAt, zone);

    const durationMillis = useSelector(
      form.store,
      (state) =>
        state.values.interval.stoppedAt - state.values.interval.startedAt
    );

    return (
      <div {...stylex.props(styles.root)}>
        <div {...stylex.props(styles.timeProperties)}>
          <form.AppField
            name="interval.startedAt"
            listeners={{
              onChange: ({ value }) => {
                form.setFieldValue(
                  "interval.stoppedAt",
                  value + durationMillis
                );
              },
            }}
            children={(field) => (
              <field.TimeCombobox
                field={{ xstyle: styles.timePropertiesField }}
                label={{
                  children: "Started at",
                  xstyle: a11yStyles.visuallyHidden,
                }}
                zone={zone}
                timeCombobox={{
                  items: instantsEvery(
                    zonedDayBounds(start).start,
                    zonedDayBounds(start).end,
                    timeEntryStep
                  ),
                  itemsForQuery: (query) => clockTimesOnDay(query, start),
                  trigger: {
                    xstyle: styles.timePropertiesTrigger,
                    render: ({ children, ...props }) => (
                      <button type="button" {...props}>
                        <Icons.Clock />
                        {children}
                      </button>
                    ),
                  },
                }}
              />
            )}
          />
          <form.AppField
            name="interval.stoppedAt"
            children={(field) => (
              <field.TimeCombobox
                field={{ xstyle: styles.timePropertiesField }}
                label={{
                  children: "Stopped at",
                  xstyle: a11yStyles.visuallyHidden,
                }}
                zone={zone}
                timeCombobox={{
                  items: instantsEvery(
                    DateTime.startOf(start, "day"),
                    DateTime.addDuration(start, stopChoicesWindow),
                    timeEntryStep
                  ).filter((time) => DateTime.isGreaterThan(time, start)),
                  itemsForQuery: (query) => [
                    ...timesAfterDuration(query, start),
                    ...clockTimesAfter(query, start),
                  ],
                  itemLabel: (time) => (
                    <div {...stylex.props(styles.stoppedAtLabel)}>
                      <span {...stylex.props(styles.stoppedAtLabelTime)}>
                        {timeFormat.time(time)}
                      </span>
                      <span {...stylex.props(styles.stoppedAtLabelDuration)}>
                        {formatDuration(DateTime.distance(start, time))}
                      </span>
                    </div>
                  ),
                  trigger: {
                    xstyle: styles.timePropertiesTrigger,
                    render: ({ children, ...props }) => (
                      <button type="button" {...props}>
                        <Icons.ArrowRight />
                        {children}
                      </button>
                    ),
                  },
                }}
              />
            )}
          />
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
                  noProjectOption,
                  ...projects
                    .filter(
                      (project) =>
                        canAssignProject(project) ||
                        project.id === field.state.value
                    )
                    .map((project) => ({
                      value: project.id,
                      ...projectOption(project),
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
                  ...activities
                    .filter(
                      (activity) =>
                        canAssignActivity(activity) ||
                        activity.id === field.state.value
                    )
                    .map((activity) => ({
                      label: activity.name,
                      value: activity.id,
                    })),
                ],
              }}
            />
          )}
        />
        <form.AppField
          name="notes"
          children={(field) => (
            <field.Textarea
              label={{
                children: "Notes",
                xstyle: a11yStyles.visuallyHidden,
              }}
              textarea={{ placeholder: "Add notes..." }}
            />
          )}
        />
      </div>
    );
  },
});
