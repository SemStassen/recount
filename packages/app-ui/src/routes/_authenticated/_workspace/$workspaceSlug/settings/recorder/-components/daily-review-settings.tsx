import { useAtom, useAtomValue } from "@effect/atom-react";
import { Input } from "@recount/ui/input";
import { motionTransitions } from "@recount/ui/motion";
import { Spinner } from "@recount/ui/spinner";
import { Switch } from "@recount/ui/switch";
import { $color, $fontSize } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Effect } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";
import { AnimatePresence, motion } from "motion/react";

import type {
  DailyReviewSettings as Settings,
  WorkSuggestions,
} from "#host/work-suggestions.ts";

import {
  SettingsGroup,
  SettingsGroupRow,
} from "../../-components/settings-group.tsx";
import {
  SettingsSection,
  SettingsSubsection,
} from "../../-components/settings-section.tsx";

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
  const [saveResult, save] = useAtom(atoms.setSettings);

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
                    label="Suggest during the day"
                    description={
                      <>
                        Finished stretches of recorded work become suggestions
                        every 15 minutes, on this Mac only.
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
                </SettingsGroup>
              </SettingsSubsection>
              <SettingsSubsection title="Reminder">
                <SettingsGroup>
                  <SettingsGroupRow
                    label="Remind me to review"
                    description="On workdays, prepares the day's suggestions and notifies you when some are waiting. Nothing waiting, no notification."
                  >
                    <Switch
                      aria-label="Remind me to review the day"
                      checked={reminder.enabled}
                      disabled={saveResult.waiting}
                      onCheckedChange={(enabled) => {
                        save({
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
                          description="Missed by more than an hour, for example while the Mac slept, it waits for the next workday."
                          xstyle={styles.revealedRow}
                        >
                          <Input
                            type="time"
                            aria-label="Reminder time"
                            required={true}
                            // Saved on blur. A save on each change would interrupt the user while they type
                            // the minutes.
                            defaultValue={`${String(Math.floor(reminder.minutesAfterMidnight / 60)).padStart(2, "0")}:${String(reminder.minutesAfterMidnight % 60).padStart(2, "0")}`}
                            onBlur={(event) => {
                              const [hour, minute] = event.currentTarget.value
                                .split(":")
                                .map(Number);

                              if (
                                hour !== undefined &&
                                minute !== undefined &&
                                hour * 60 + minute !==
                                  reminder.minutesAfterMidnight
                              ) {
                                save({
                                  ...settings,
                                  reminder: {
                                    ...reminder,
                                    minutesAfterMidnight: hour * 60 + minute,
                                  },
                                });
                              }
                            }}
                            xstyle={styles.time}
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
  time: {
    width: "auto",
  },
  error: {
    color: $color.destructive,
    fontSize: $fontSize.sm,
  },
});
