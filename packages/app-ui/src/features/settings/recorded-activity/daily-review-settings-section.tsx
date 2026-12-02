import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import { Spinner } from "@recount/ui/spinner";
import { Switch } from "@recount/ui/switch";
import { $color, $fontSize } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Duration, Effect } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useTransition } from "react";

import { TimeCombobox } from "#components/time-combobox.tsx";
import {
  SettingsGroup,
  SettingsGroupCollapsible,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import {
  SettingsSection,
  SettingsSubsection,
} from "#features/settings/settings-section.tsx";
import type { DailyReview, DailyReviewSettings } from "#host/daily-review.ts";
import { instantsEvery } from "#lib/date-time.ts";
import { showExitToast } from "#runtime/ui-services.ts";
import { useRunWorkspaceEffect } from "#runtime/use-run-effect.ts";
import { clockTimesOnDay } from "#utils/time-text.ts";

import { dailyReviewSettingsQuery } from "./daily-review-settings-query.ts";

const reminderTimeStep = Duration.minutes(15);

// The reminder is a clock time, not an instant. A day in a zone without clock changes has
// every clock time exactly once, also when the local day has a daylight saving change.
const clockDay = DateTime.makeZonedUnsafe(0, {
  timeZone: DateTime.zoneMakeOffset(0),
});

interface DailyReviewSettingsSectionProps {
  readonly operations: DailyReview;
}

const styles = stylex.create({
  error: {
    color: $color.destructive,
    fontSize: $fontSize.sm,
  },
});

export function DailyReviewSettingsSection({
  operations,
}: DailyReviewSettingsSectionProps) {
  const settingsQuery = dailyReviewSettingsQuery(operations);
  const settingsResult = useAtomValue(settingsQuery);
  const refreshSettings = useAtomRefresh(settingsQuery);
  const runEffect = useRunWorkspaceEffect();
  const [isSaving, startTransition] = useTransition();

  const save = (next: DailyReviewSettings) => {
    startTransition(async () => {
      await runEffect(
        Effect.gen(function* () {
          const exit = yield* Effect.exit(operations.setSettings(next));

          refreshSettings();
          yield* showExitToast(exit, {
            failure: "Couldn't save your daily review settings",
          });
        })
      );
    });
  };

  return (
    <SettingsSection title="Daily review">
      {AsyncResult.match(settingsResult, {
        onInitial: () => (
          <output aria-label="Loading the daily review settings">
            <Spinner size="sm" />
          </output>
        ),
        onFailure: () => (
          <p role="alert" {...stylex.props(styles.error)}>
            The daily review settings could not be read. Restart Recount and try
            again.
          </p>
        ),
        onSuccess: ({ value: settings }) => {
          const { reminder } = settings;

          return (
            <>
              <SettingsSubsection title="Suggestions">
                <SettingsGroup>
                  <SettingsGroupRow
                    label="Background suggestions"
                    description="Suggest time entries from your recorded activity throughout the day."
                  >
                    <Switch
                      aria-label="Background suggestions"
                      checked={settings.backgroundGeneration}
                      disabled={isSaving}
                      onCheckedChange={(backgroundGeneration) => {
                        save({ ...settings, backgroundGeneration });
                      }}
                    />
                  </SettingsGroupRow>
                </SettingsGroup>
              </SettingsSubsection>
              <SettingsSubsection title="Reminder">
                <SettingsGroup>
                  <SettingsGroupRow
                    label="Review reminder"
                    description="Get a notification on workdays when suggestions are waiting."
                  >
                    <Switch
                      aria-label="Review reminder"
                      checked={reminder.enabled}
                      disabled={isSaving}
                      onCheckedChange={(enabled) => {
                        save({
                          ...settings,
                          reminder: { ...reminder, enabled },
                        });
                      }}
                    />
                  </SettingsGroupRow>
                  <SettingsGroupCollapsible open={reminder.enabled}>
                    <SettingsGroupRow label="Reminder time">
                      <TimeCombobox
                        value={DateTime.setParts(clockDay, {
                          hour: Math.floor(reminder.minutesAfterMidnight / 60),
                          minute: reminder.minutesAfterMidnight % 60,
                        })}
                        onValueChange={(time) => {
                          const { hour, minute } = DateTime.toParts(time);

                          save({
                            ...settings,
                            reminder: {
                              ...reminder,
                              minutesAfterMidnight: hour * 60 + minute,
                            },
                          });
                        }}
                        items={instantsEvery(
                          clockDay,
                          DateTime.endOf(clockDay, "day"),
                          reminderTimeStep
                        )}
                        itemsForQuery={(query) =>
                          clockTimesOnDay(query, clockDay)
                        }
                        disabled={isSaving}
                        trigger={{
                          "aria-label": "Reminder time",
                          render: ({ children, ...props }) => (
                            <button type="button" {...props}>
                              <Icons.Clock />
                              {children}
                            </button>
                          ),
                        }}
                      />
                    </SettingsGroupRow>
                  </SettingsGroupCollapsible>
                </SettingsGroup>
              </SettingsSubsection>
            </>
          );
        },
      })}
    </SettingsSection>
  );
}
