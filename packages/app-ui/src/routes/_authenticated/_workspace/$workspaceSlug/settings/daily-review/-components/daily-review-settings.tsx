import { useAtom, useAtomValue } from "@effect/atom-react";
import { Input } from "@recount/ui/input";
import { Spinner } from "@recount/ui/spinner";
import { Switch } from "@recount/ui/switch";
import { $color, $fontSize } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi } from "@tanstack/react-router";
import { DateTime, Effect } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";

import { calendarSelectionAtom } from "#features/time-tracking/calendar/calendar-state.ts";
import type {
  DailyReview,
  DailyReviewSettings as Settings,
  ReviewSession,
} from "#host/daily-review.ts";
import { formatDuration } from "#lib/utils/date-time-format.ts";

import {
  SettingsGroup,
  SettingsGroupRow,
} from "../../-components/settings-group.tsx";
import { SettingsSection } from "../../-components/settings-section.tsx";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

/** Each host gets its own settings and history state, owned by atom subscribers. */
const dailyReviewAtoms = Atom.family((operations: DailyReview) => {
  const settings = Atom.make(
    operations.getSettings.pipe(Effect.tapDefect(Effect.logError))
  );

  const setSettings = Atom.fn((next: Settings, get) =>
    operations.setSettings(next).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          get.refresh(settings);
        })
      ),
      Effect.tapDefect(Effect.logError)
    )
  );

  const sessions = Atom.make(
    operations.listSessions.pipe(Effect.tapDefect(Effect.logError))
  );

  return { settings, setSettings, sessions };
});

export function DailyReviewSettings({
  operations,
}: {
  readonly operations: DailyReview;
}) {
  const atoms = dailyReviewAtoms(operations);
  const settingsResult = useAtomValue(atoms.settings);
  const [saveResult, save] = useAtom(atoms.setSettings);

  const workspaceName = workspaceRoute.useRouteContext({
    select: ({ workspace }) => workspace.name,
  });

  return (
    <>
      <SettingsSection
        title="Suggestions"
        description={`Recount follows the Workspace you open in the calendar, now ${workspaceName}.`}
      >
        {AsyncResult.match(settingsResult, {
          onInitial: () => (
            <output aria-label="Loading the daily review settings">
              <Spinner size="sm" />
            </output>
          ),
          onFailure: () => (
            <p role="alert" {...stylex.props(styles.error)}>
              The daily review settings could not be read. Restart Recount and
              try again.
            </p>
          ),
          onSuccess: ({ value: settings }) => {
            const { reminder } = settings;

            const hours = String(
              Math.floor(reminder.minutesAfterMidnight / 60)
            );

            const minutes = String(reminder.minutesAfterMidnight % 60);

            return (
              <SettingsGroup>
                <SettingsGroupRow
                  label="Suggest during the day"
                  description={
                    <>
                      While recording is on, finished stretches of work become
                      suggestions every 15 minutes, on this Mac only.
                      {AsyncResult.isFailure(saveResult) && (
                        <span role="alert" {...stylex.props(styles.error)}>
                          {" "}
                          Could not save. Try again.
                        </span>
                      )}
                    </>
                  }
                >
                  <Switch
                    aria-label="Suggest during the day"
                    checked={settings.backgroundGeneration}
                    disabled={saveResult.waiting}
                    onCheckedChange={(backgroundGeneration) => {
                      save({ ...settings, backgroundGeneration });
                    }}
                  />
                </SettingsGroupRow>
                <SettingsGroupRow
                  label="Remind me to review"
                  description="On workdays, a notification when suggestions are waiting. Nothing waiting, no notification."
                >
                  <Switch
                    aria-label="Remind me to review the day"
                    checked={reminder.enabled}
                    disabled={saveResult.waiting}
                    onCheckedChange={(enabled) => {
                      save({ ...settings, reminder: { ...reminder, enabled } });
                    }}
                  />
                </SettingsGroupRow>
                <SettingsGroupRow
                  label="Reminder time"
                  description="Missed by more than an hour, for example while the Mac slept, it waits for the next workday."
                >
                  <Input
                    type="time"
                    aria-label="Reminder time"
                    required={true}
                    disabled={!reminder.enabled || saveResult.waiting}
                    value={`${hours.padStart(2, "0")}:${minutes.padStart(2, "0")}`}
                    onChange={(event) => {
                      const [hour, minute] = event.currentTarget.value
                        .split(":")
                        .map(Number);

                      if (hour !== undefined && minute !== undefined) {
                        save({
                          ...settings,
                          reminder: {
                            enabled: true,
                            minutesAfterMidnight: hour * 60 + minute,
                          },
                        });
                      }
                    }}
                    xstyle={styles.time}
                  />
                </SettingsGroupRow>
              </SettingsGroup>
            );
          },
        })}
      </SettingsSection>
      <SessionsSection result={useAtomValue(atoms.sessions)} />
    </>
  );
}

function SessionsSection({
  result,
}: {
  readonly result: AsyncResult.AsyncResult<
    ReadonlyArray<ReviewSession>,
    unknown
  >;
}) {
  const calendarZone = useAtomValue(calendarSelectionAtom).focusedDay.zone;

  return (
    <SettingsSection
      title="Recent reviews"
      description="How long your last ten reviews took, measured on this Mac only."
    >
      {AsyncResult.match(result, {
        onInitial: () => (
          <output aria-label="Loading recent reviews">
            <Spinner size="sm" />
          </output>
        ),
        onFailure: () => (
          <p role="alert" {...stylex.props(styles.error)}>
            Recent reviews could not be read.
          </p>
        ),
        onSuccess: ({ value: sessions }) =>
          sessions.length === 0 ? (
            <p {...stylex.props(styles.muted)}>
              Nothing reviewed yet. Accept or dismiss a suggestion to start.
            </p>
          ) : (
            <SettingsGroup>
              {sessions.map((session) => {
                const decisions = [
                  session.accepted > 0 && `${session.accepted} accepted`,
                  session.acceptedWithEdits > 0 &&
                    `${session.acceptedWithEdits} edited`,
                  session.dismissed > 0 && `${session.dismissed} dismissed`,
                ].filter((part) => part !== false);

                return (
                  <SettingsGroupRow
                    key={`${session.day.workspaceId}:${session.startedAt}`}
                    label={DateTime.format(
                      DateTime.makeZonedUnsafe(session.day.start, {
                        timeZone: calendarZone,
                      }),
                      { dateStyle: "medium" }
                    )}
                    description={decisions.join(", ")}
                  >
                    <span {...stylex.props(styles.muted)}>
                      {formatDuration(
                        DateTime.makeUnsafe(session.startedAt),
                        DateTime.makeUnsafe(session.endedAt)
                      )}
                    </span>
                  </SettingsGroupRow>
                );
              })}
            </SettingsGroup>
          ),
      })}
    </SettingsSection>
  );
}

const styles = stylex.create({
  time: {
    width: "auto",
  },
  muted: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  error: {
    color: $color.destructive,
    fontSize: $fontSize.sm,
  },
});
