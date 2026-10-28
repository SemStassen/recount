import { useAtomValue } from "@effect/atom-react";
import type { Timer } from "@recount/domain/time-tracking";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { useToastManager } from "@recount/ui/toast";
import { $fontFamily, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Duration, Exit, Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import { nowEpochSecondsAtom } from "#atoms/clock.ts";
import {
  getActiveTimerQuery,
  startTimerMutation,
  stopTimerMutation,
} from "#atoms/time-tracking.ts";
import {
  useWorkspaceAtomValue,
  useWorkspaceAtomSet,
} from "#hooks/workspace-atoms.ts";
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

  const startTimer = useWorkspaceAtomSet(startTimerMutation, {
    mode: "promiseExit",
  });

  const stopTimer = useWorkspaceAtomSet(stopTimerMutation, {
    mode: "promiseExit",
  });

  const handleClick = async (activeTimer: Timer | null) => {
    if (activeTimer) {
      const exit = await stopTimer({
        id: activeTimer.id,
        stoppedAt: DateTime.nowUnsafe(),
      });

      if (Exit.isFailure(exit)) {
        toastManager.add({
          type: "error",
          title: "Couldn't stop timer",
          description: failureMessage(exit.cause, {
            "rpc/v1/TimeEntryNotFoundError": "This timer no longer exists.",
            "rpc/v1/TimerExpectedError": "This timer was already stopped.",
            "rpc/v1/NoActiveTimerError": "There's no running timer to stop.",
            "rpc/v1/InvalidTimeEntryIntervalError":
              "The timer must run for a moment before it stops.",
          }),
        });
      }

      return;
    }

    const exit = await startTimer({ startedAt: DateTime.nowUnsafe() });

    Exit.match(exit, {
      onSuccess: () => {
        track({ name: "timer_started" });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't start timer",
          description: failureMessage(cause, {
            "rpc/v1/TimerAlreadyRunningError": "A timer is already running.",
            "rpc/v1/ProjectNotFoundError":
              "The selected project no longer exists.",
            "rpc/v1/ActivityNotFoundError":
              "The selected activity no longer exists.",
            "rpc/v1/ActivityNotAssignableError":
              "Archived activities can't be assigned to time entries.",
            "rpc/v1/ProjectNotAssignableError":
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
