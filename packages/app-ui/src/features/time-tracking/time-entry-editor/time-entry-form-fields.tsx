import { Icons } from "@recount/ui/icons";
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Duration } from "effect";
import { AsyncResult } from "effect/reactivity";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";
import {
  formatDuration,
  formatTimeWithMinutes,
} from "#lib/utils/date-time-format.ts";
import {
  instantsEvery,
  zonedDayBounds,
  zonedFromMillis,
} from "#lib/utils/date-time.ts";

import type { TimeEntryFormValues } from "./time-entry-editor-state.ts";
import { TimeEntryPicker } from "./time-entry-picker.tsx";
import type { TimeEntryEditor } from "./use-time-entry-editor.ts";

const TIME_STEP = Duration.minutes(15);

const STOP_CHOICES_WINDOW = Duration.hours(24);

function getStartedAtChoices(value: number, day: DateTime.Zoned) {
  const { start, end } = zonedDayBounds(day);

  return [
    {
      label: formatTimeWithMinutes(zonedFromMillis(value, day.zone)),
      value,
    },
    ...instantsEvery(start, end, TIME_STEP)
      .filter((time) => DateTime.toEpochMillis(time) !== value)
      .map((time) => ({
        label: formatTimeWithMinutes(time),
        value: DateTime.toEpochMillis(time),
      })),
  ];
}

function getStoppedAtChoices(
  value: number,
  startedAt: number,
  zone: DateTime.TimeZone
) {
  const start = zonedFromMillis(startedAt, zone);

  return [
    {
      label: formatTimeWithMinutes(zonedFromMillis(value, zone)),
      value,
    },
    ...instantsEvery(
      DateTime.addDuration(start, TIME_STEP),
      DateTime.addDuration(start, STOP_CHOICES_WINDOW),
      TIME_STEP
    )
      .filter((time) => DateTime.toEpochMillis(time) !== value)
      .map((time) => ({
        label: (
          <div {...stylex.props(styles.stoppedAtLabel)}>
            <span {...stylex.props(styles.stoppedAtLabelTime)}>
              {formatTimeWithMinutes(time)}
            </span>
            <span {...stylex.props(styles.stoppedAtLabelDuration)}>
              {formatDuration(start, time)}
            </span>
          </div>
        ),
        value: DateTime.toEpochMillis(time),
      })),
  ];
}

export function TimeEntryFormFields({
  values,
  zone,
  isDisabled,
  onChange,
}: {
  readonly values: TimeEntryFormValues;
  readonly zone: DateTime.TimeZone;
  readonly isDisabled: boolean;
  readonly onChange: TimeEntryEditor["handleFieldChange"];
}) {
  const projects = useWorkspaceAtomValue(listProjectsQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const activities = useWorkspaceAtomValue(listActivitiesQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const selectedDayZoned = DateTime.setZone(
    DateTime.makeUnsafe(values.startedAt),
    zone
  );

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.timeProperties)}>
        <TimeEntryPicker
          name="startedAt"
          xstyle={styles.timePropertiesField}
          label="Started at"
          value={values.startedAt}
          items={getStartedAtChoices(values.startedAt, selectedDayZoned)}
          isDisabled={isDisabled}
          onChange={(value) => {
            if (value !== null) {
              onChange({ field: "startedAt", value });
            }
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
        <TimeEntryPicker
          name="stoppedAt"
          xstyle={styles.timePropertiesField}
          itemToStringLabel={(item) =>
            formatTimeWithMinutes(zonedFromMillis(item.value, zone))
          }
          label="Stopped at"
          value={values.stoppedAt}
          items={getStoppedAtChoices(values.stoppedAt, values.startedAt, zone)}
          isDisabled={isDisabled}
          onChange={(value) => {
            if (value !== null) {
              onChange({ field: "stoppedAt", value });
            }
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
      </div>
      <TimeEntryPicker
        name="projectId"
        label="Project"
        value={values.projectId}
        items={[
          { label: "No project", value: null },
          ...projects.map((project) => ({
            label: project.name,
            value: project.id,
          })),
        ]}
        isDisabled={isDisabled}
        onChange={(value) => {
          onChange({ field: "projectId", value });
        }}
      />
      <TimeEntryPicker
        name="activityId"
        label="Activity"
        value={values.activityId}
        items={[
          { label: "No activity", value: null },
          ...activities.map((activity) => ({
            label: activity.name,
            value: activity.id,
          })),
        ]}
        isDisabled={isDisabled}
        onChange={(value) => {
          onChange({ field: "activityId", value });
        }}
      />
    </div>
  );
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
  timePropertiesField: { flex: 1 },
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
