import { useAtom, useAtomValue } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import { motionTransitions } from "@recount/ui/motion";
import { Spinner } from "@recount/ui/spinner";
import { Switch } from "@recount/ui/switch";
import { useToastManager } from "@recount/ui/toast";
import { $color, $fontSize } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Duration, Effect, Exit } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";
import { AnimatePresence, motion } from "motion/react";

import { TimeCombobox } from "#components/time-combobox.tsx";
import type {
  DailyReviewSettings as Settings,
  WorkSuggestions,
} from "#host/work-suggestions.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { suggestClockTimes } from "#lib/time-suggestions.ts";
import { instantsEvery, zonedDayBounds } from "#lib/utils/date-time.ts";

import {
  SettingsGroup,
  SettingsGroupRow,
} from "../../-components/settings-group.tsx";
import {
  SettingsSection,
  SettingsSubsection,
} from "../../-components/settings-section.tsx";

const REMINDER_TIME_STEP = Duration.minutes(15);

// The reminder is a clock time, not an instant. A day in a zone without clock changes has
// every clock time exactly once, also when the local day has a daylight saving change.
const CLOCK_DAY = DateTime.makeZonedUnsafe(0, {
  timeZone: DateTime.zoneMakeOffset(0),
});

const dailyReviewAtoms = Atom.family((operations: WorkSuggestions) => {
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

  return { settings, setSettings };
});

export function DailyReviewSettings({
  operations,
}: {
  readonly operations: WorkSuggestions;
}) {
  const atoms = dailyReviewAtoms(operations);
  const settingsResult = useAtomValue(atoms.settings);

  const [saveResult, setSettings] = useAtom(atoms.setSettings, {
    mode: "promiseExit",
  });

  const toastManager = useToastManager();

  const save = async (next: Settings) => {
    const exit = await setSettings(next);

    if (Exit.isFailure(exit)) {
      toastManager.add({
        type: "error",
        title: "Couldn't save your daily review settings",
        description: failureMessage(exit.cause, {}),
      });
    }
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
                    description="Suggest time entries from your recorded work throughout the day."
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
                  <AnimatePresence initial={false}>
                    {reminder.enabled && (
                      <motion.div
                        key="reminder-time"
                        initial={{ height: 0 }}
                        animate={{ height: "auto" }}
                        exit={{ height: 0 }}
                        transition={motionTransitions.standard}
                        {...stylex.props(styles.reveal)}
                      >
                        <SettingsGroupRow
                          label="Reminder time"
                          xstyle={styles.revealedRow}
                        >
                          <TimeCombobox
                            value={DateTime.setParts(CLOCK_DAY, {
                              hour: Math.floor(
                                reminder.minutesAfterMidnight / 60
                              ),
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
                              CLOCK_DAY,
                              zonedDayBounds(CLOCK_DAY).end,
                              REMINDER_TIME_STEP
                            )}
                            suggest={(text) =>
                              suggestClockTimes(text, CLOCK_DAY)
                            }
                            trigger={{
                              "aria-label": "Reminder time",
                              disabled: saveResult.waiting,
                              render: ({ children, ...props }) => (
                                <button type="button" {...props}>
                                  <Icons.Clock />
                                  {children}
                                </button>
                              ),
                            }}
                          />
                        </SettingsGroupRow>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </SettingsGroup>
              </SettingsSubsection>
            </>
          );
        },
      })}
    </SettingsSection>
  );
}

const styles = stylex.create({
  reveal: {
    overflow: "hidden",
  },
  // The divider belongs to the revealed row, so it is clipped with the row instead of
  // disappearing at the end of the exit animation.
  revealedRow: {
    borderTopWidth: 1,
  },
  error: {
    color: $color.destructive,
    fontSize: $fontSize.sm,
  },
});
