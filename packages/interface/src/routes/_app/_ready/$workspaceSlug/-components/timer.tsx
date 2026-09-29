import { useAtomValue } from "@effect/atom-react";
import type { Timer as ITimer } from "@recount/modules/time-tracking";
import { Button } from "@recount/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxList,
  ComboboxItem,
  ComboboxTrigger,
  ComboboxInput,
} from "@recount/ui/combobox";
import { Icons } from "@recount/ui/icons";
import {
  fontFamilyVars,
  fontSizeVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Duration } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import { nowEpochSecondsAtom } from "#atoms/clock.ts";
import {
  getActiveTimerQuery,
  startTimerMutation,
  stopTimerMutation,
} from "#atoms/time-tracking.ts";
import {
  useWorkspaceAtomValue,
  useWorkspaceAtomSet,
} from "#atoms/workspace-scope.tsx";

const formatDuration = (seconds: number) => {
  const parts = Duration.parts(Duration.seconds(seconds));
  const hours = parts.days * 24 + parts.hours;

  return `${hours}:${String(parts.minutes).padStart(2, "0")}:${String(
    parts.seconds
  ).padStart(2, "0")}`;
};

interface TimerDurationProps {
  timer: ITimer | null;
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

export function Timer() {
  const timer = useWorkspaceAtomValue(getActiveTimerQuery).pipe(
    AsyncResult.getOrElse(() => null)
  );

  const startTimer = useWorkspaceAtomSet(startTimerMutation);

  const stopTimer = useWorkspaceAtomSet(stopTimerMutation);

  const handleClick = () => {
    if (timer) {
      stopTimer({
        payload: {
          id: timer.id,
          stoppedAt: DateTime.nowUnsafe(),
        },
      });

      return;
    }

    startTimer({
      payload: {
        startedAt: DateTime.nowUnsafe(),
      },
    });
  };

  return (
    <div>
      <div {...stylex.props(styles.root)}>
        <TimerDuration timer={timer} />
        <Button size="xl" onClick={handleClick}>
          {timer ? <Icons.Pause /> : <Icons.Play />}
        </Button>
      </div>
      <Combobox>
        <ComboboxTrigger>Project</ComboboxTrigger>
        <ComboboxContent>
          <ComboboxInput placeholder="Set project to..." />
          <ComboboxEmpty>No matching projects</ComboboxEmpty>
          <ComboboxList>
            <ComboboxItem>A</ComboboxItem>
            <ComboboxItem>B</ComboboxItem>
            <ComboboxItem>C</ComboboxItem>
            <ComboboxItem>D</ComboboxItem>
            <ComboboxItem>E</ComboboxItem>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  );
}

const styles = stylex.create({
  root: {
    gap: spacingVars[3],
    alignItems: "center",
    display: "flex",
    flexDirection: "row",
  },
  duration: {
    fontFamily: fontFamilyVars.monospace,
    fontSize: fontSizeVars.lg,
  },
});
