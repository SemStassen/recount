import { useAtomValue } from "@effect/atom-react";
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
import { DateTime } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import { nowSecondsAtom } from "#/atoms/clock.ts";
import {
  activeTimerQuery,
  startTimerMutation,
  stopTimerMutation,
} from "#/atoms/time-tracking.ts";
import {
  useWorkspaceAtomValue,
  useWorkspaceAtomSet,
} from "#/atoms/workspace-scope.tsx";

const formatDuration = (seconds: number) => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  return `${hours}:${String(minutes).padStart(2, "0")}:${String(
    remainingSeconds
  ).padStart(2, "0")}`;
};

export function Timer() {
  const nowSeconds = useAtomValue(nowSecondsAtom);

  const timer = useWorkspaceAtomValue(activeTimerQuery).pipe(
    AsyncResult.getOrElse(() => null)
  );

  const startTimer = useWorkspaceAtomSet(startTimerMutation);
  const stopTimer = useWorkspaceAtomSet(stopTimerMutation);

  const durationSeconds = timer
    ? Math.max(
        0,
        nowSeconds - Math.floor(timer.startedAt.epochMilliseconds / 1000)
      )
    : 0;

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
        <div {...stylex.props(styles.duration)}>
          {formatDuration(durationSeconds)}
        </div>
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
