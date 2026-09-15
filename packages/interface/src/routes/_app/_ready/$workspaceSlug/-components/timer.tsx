import { useAtomSet, useAtomValue } from "@effect/atom-react";
import type { WorkspaceId } from "@recount/kernel";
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

import {
  activeTimerReactivityKeys,
  activeTimerQuery,
  startTimerMutation,
  stopTimerMutation,
} from "#/atoms/time-entry-atoms.ts";
import { nowSecondsAtom } from "#/atoms/time.ts";
import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

const formatDuration = (seconds: number) => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  return `${hours}:${String(minutes).padStart(2, "0")}:${String(
    remainingSeconds
  ).padStart(2, "0")}`;
};

export function Timer({ workspaceId }: { workspaceId: WorkspaceId }) {
  const rpc = workspaceRpc(workspaceId);

  const nowSeconds = useAtomValue(nowSecondsAtom);

  const timer = useAtomValue(activeTimerQuery(workspaceId)).pipe(
    AsyncResult.getOrElse(() => null)
  );

  const startTimer = useAtomSet(startTimerMutation);
  const stopTimer = useAtomSet(stopTimerMutation);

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
        headers: rpc.headers,
        reactivityKeys: rpc.reactivityKeys(activeTimerReactivityKeys),
      });

      return;
    }

    startTimer({
      payload: {
        startedAt: DateTime.nowUnsafe(),
      },
      headers: rpc.headers,
      reactivityKeys: rpc.reactivityKeys(activeTimerReactivityKeys),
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
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap: spacingVars[3],
  },
  duration: {
    fontFamily: fontFamilyVars.monospace,
    fontSize: fontSizeVars.lg,
  },
});
