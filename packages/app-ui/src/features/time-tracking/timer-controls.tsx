import { useAtomValue } from "@effect/atom-react";
import {
  StartTimerCommand,
  StopTimerCommand,
} from "@recount/domain/time-tracking";
import type { Timer } from "@recount/domain/time-tracking";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { $fontFamily, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Duration, Exit, Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import { nowEpochSecondsAtom } from "#atoms/clock.ts";
import { findActiveTimerQuery } from "#atoms/time-tracking.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";
import { track } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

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
  const exitToast = useExitToast();

  // Until the active timer is known, the button cannot tell starting from stopping.
  const timer = useWorkspaceAtomValue(findActiveTimerQuery).pipe(
    AsyncResult.value
  );

  const { pushCommands, isPending } = usePushCommands();

  const handleClick = async (activeTimer: Timer | null) => {
    if (activeTimer) {
      const exit = await pushCommands([
        StopTimerCommand.make({
          input: { id: activeTimer.id },
        }),
      ]);

      exitToast(exit, {
        failure: "Couldn't stop timer",
        errorMessages: {
          "time-tracking/TimeEntryNotFoundError":
            "This timer no longer exists.",
          "time-tracking/TimerExpectedError": "This timer was already stopped.",
          "time-tracking/InvalidTimeEntryIntervalError":
            "The timer must run for a moment before it stops.",
        },
      });

      return;
    }

    const exit = await pushCommands([StartTimerCommand.make({ input: {} })]);

    exitToast(exit, {
      failure: "Couldn't start timer",
      errorMessages: {
        "time-tracking/TimerAlreadyRunningError": "A timer is already running.",
        "project/ProjectNotFoundError":
          "The selected project no longer exists.",
        "activity/ActivityNotFoundError":
          "The selected activity no longer exists.",
        "time-tracking/ActivityNotAssignableError":
          "Archived activities can't be assigned to time entries.",
        "time-tracking/ProjectNotAssignableError":
          "Archived projects can't be assigned to time entries.",
      },
    });

    if (Exit.isSuccess(exit)) {
      track({ name: "timer_started" });
    }
  };

  return (
    <div>
      <div {...stylex.props(styles.root)}>
        <TimerDuration timer={Option.getOrNull(timer)} />
        <Button
          size="xl"
          disabled={Option.isNone(timer) || isPending}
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
