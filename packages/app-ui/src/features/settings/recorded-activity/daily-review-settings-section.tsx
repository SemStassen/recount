import { useAtom, useAtomValue } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import { Spinner } from "@recount/ui/spinner";
import { Switch } from "@recount/ui/switch";
import { $color, $fontSize } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Duration, Effect } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";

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
import { useExitToast } from "#hooks/use-exit-toast.ts";
import type {
  DailyReviewSettings,
  WorkSuggestions,
} from "#host/work-suggestions.ts";
import { instantsEvery } from "#lib/date-time.ts";
import { clockTimesOnDay } from "#utils/time-text.ts";

const reminderTimeStep = Duration.minutes(15);

// The reminder is a clock time, not an instant. A day in a zone without clock changes has
// every clock time exactly once, also when the local day has a daylight saving change.
const clockDay = DateTime.makeZonedUnsafe(0, {
  timeZone: DateTime.zoneMakeOffset(0),
});

const dailyReviewAtoms = Atom.family((operations: WorkSuggestions) => {
  const settings = Atom.make(
    operations.getSettings.pipe(Effect.tapDefect(Effect.logError))
  );

  const setSettings = Atom.fn((next: DailyReviewSettings, get) =>
    operations.setSettings(next).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          get.refresh(settings);
        })
      ),
      Effect.tapDefect(Effect.logError)
    )
  );

  return { settings, setSettings };
});

interface DailyReviewSettingsSectionProps {
  readonly operations: WorkSuggestions;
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
  const atoms = dailyReviewAtoms(operations);
  const settingsResult = useAtomValue(atoms.settings);

  const [saveResult, setSettings] = useAtom(atoms.setSettings, {
    mode: "promiseExit",
  });

  const exitToast = useExitToast();

  const save = async (next: DailyReviewSettings) => {
    const exit = await setSettings(next);

    exitToast(exit, { failure: "Couldn't save your daily review settings" });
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
                      disabled={saveResult.waiting}
                      onCheckedChange={(backgroundGeneration) => {
                        void save({ ...settings, backgroundGeneration });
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
                      disabled={saveResult.waiting}
                      onCheckedChange={(enabled) => {
                        void save({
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

                          void save({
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
                        disabled={saveResult.waiting}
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
