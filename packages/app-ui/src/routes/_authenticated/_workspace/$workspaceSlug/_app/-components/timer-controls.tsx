import { useAtomValue } from "@effect/atom-react";
import {
  StartTimerCommand,
  StopTimerCommand,
} from "@recount/domain/time-tracking";
import type { Timer } from "@recount/domain/time-tracking";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { useToastManager } from "@recount/ui/toast";
import { $fontFamily, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Duration, Exit, Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import { nowEpochSecondsAtom } from "#atoms/clock.ts";
import { getActiveTimerQuery } from "#atoms/time-tracking.ts";
import { usePushCommand } from "#hooks/use-push-command.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { track } from "#runtime/runtime.ts";

const formatDuration = (seconds: number) => {
  const parts = Duration.parts(Duration.seconds(seconds));
  const hours = parts.days * 24 + parts.hours;

  return `${hours}:${String(parts.minutes).padStart(2, "0")}:${String(
    parts.seconds
  ).padStart(2, "0")}`;
};

interface TimerDurationProps {
  timer: Timer | null;
}

function TimerDuration({ timer }: TimerDurationProps) {
  const nowEpochSeconds = useAtomValue(nowEpochSecondsAtom);

  return (
    <div {...stylex.props(styles.duration)}>
      {timer
        ? formatDuration(
            Math.max(
              0,
              nowEpochSeconds -
                Math.floor(timer.startedAt.epochMilliseconds / 1000)
            )
          )
        : formatDuration(0)}
    </div>
  );
}

export function TimerControls() {
  const toastManager = useToastManager();

  // Until the active timer is known, the button cannot tell starting from stopping.
  const timer = useWorkspaceAtomValue(getActiveTimerQuery).pipe(
    AsyncResult.value
  );

  const pushCommand = usePushCommand();

  const handleClick = async (activeTimer: Timer | null) => {
    if (activeTimer) {
      const exit = await pushCommand(
        StopTimerCommand.make({
          input: {
            id: activeTimer.id,
            stoppedAt: DateTime.nowUnsafe(),
          },
        })
      );

      if (Exit.isFailure(exit)) {
        toastManager.add({
          type: "error",
          title: "Couldn't stop timer",
          description: failureMessage(exit.cause, {
            "time-tracking/TimeEntryNotFoundError":
              "This timer no longer exists.",
            "time-tracking/TimerExpectedError":
              "This timer was already stopped.",
            "time-tracking/NoActiveTimerError":
              "There's no running timer to stop.",
            "time-tracking/InvalidTimeEntryIntervalError":
              "The timer must run for a moment before it stops.",
          }),
        });
      }

      return;
    }

    const exit = await pushCommand(
      StartTimerCommand.make({ input: { startedAt: DateTime.nowUnsafe() } })
    );

    Exit.match(exit, {
      onSuccess: () => {
        track({ name: "timer_started" });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't start timer",
          description: failureMessage(cause, {
            "time-tracking/TimerAlreadyRunningError":
              "A timer is already running.",
            "project/ProjectNotFoundError":
              "The selected project no longer exists.",
            "activity/ActivityNotFoundError":
              "The selected activity no longer exists.",
            "time-tracking/ActivityNotAssignableError":
              "Archived activities can't be assigned to time entries.",
            "time-tracking/ProjectNotAssignableError":
              "Archived projects can't be assigned to time entries.",
          }),
        });
      },
    });
  };

  return (
    <div>
      <div {...stylex.props(styles.root)}>
        <TimerDuration timer={Option.getOrNull(timer)} />
        <Button
          size="xl"
          disabled={Option.isNone(timer)}
          onClick={() => {
            if (Option.isSome(timer)) {
              void handleClick(timer.value);
            }
          }}
        >
          {Option.getOrNull(timer) ? <Icons.Pause /> : <Icons.Play />}
        </Button>
      </div>
    </div>
  );
}

const styles = stylex.create({
  root: {
    gap: $spacing[3],
    alignItems: "center",
    display: "flex",
  },
  duration: {
    fontFamily: $fontFamily.monospace,
    fontSize: $fontSize.lg,
  },
});
