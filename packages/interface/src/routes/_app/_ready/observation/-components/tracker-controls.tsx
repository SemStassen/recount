import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { AsyncResult, Atom } from "effect/unstable/reactivity";

import { useScreenObservationAtoms } from "#/atoms/screen-observation-atoms.ts";
import type { ScreenObservationStatus } from "#/platform/screen-observation.ts";

import { ActivityHistoryPanel } from "./activity-history-panel.tsx";
import { ObservationError } from "./observation-error.tsx";

const actionLabel = (enabled: boolean, waiting: boolean): string => {
  if (waiting) {
    return "Updating...";
  }

  return enabled ? "Pause" : "Enable";
};

const statusMessage = (status: ScreenObservationStatus): string => {
  if (status.capturePreference === "paused") {
    return "Screen Capture is paused. Recorded Activity is available only while capture is running.";
  }

  if (status.collector === "running") {
    return "Screen Capture is running locally on this device.";
  }

  if (status.collector === "failed") {
    return "The collector failed. Your enabled preference is still remembered.";
  }

  return "Screen Capture is starting.";
};

export function TrackerControls() {
  const atoms = useScreenObservationAtoms();
  const status = useAtomValue(atoms.status);
  const [mutation, setCapturePreference] = useAtom(atoms.setCapturePreference);
  const [retry, retryCapture] = useAtom(atoms.retryCapture);
  const refreshStatus = useAtomRefresh(atoms.status);

  const waiting = mutation.waiting || retry.waiting;

  const enabled =
    AsyncResult.isSuccess(status) &&
    status.value.capturePreference === "enabled";

  const checkStatus = () => {
    refreshStatus();
    setCapturePreference(Atom.Reset);
    retryCapture(Atom.Reset);
  };

  return (
    <>
      <ObservationError result={mutation} checkStatus={checkStatus} />
      <ObservationError result={retry} checkStatus={checkStatus} />
      <ObservationError result={status} checkStatus={checkStatus} />
      {AsyncResult.isInitial(status) && (
        <section {...stylex.props(styles.card)} aria-busy="true">
          <p {...stylex.props(styles.muted)}>Checking screen observation...</p>
        </section>
      )}
      {AsyncResult.isSuccess(status) && (
        <>
          <section {...stylex.props(styles.card)} aria-busy={waiting}>
            <div {...stylex.props(styles.setting)}>
              <div>
                <h2 {...stylex.props(styles.cardTitle)}>Observe my screen</h2>
                <p {...stylex.props(styles.muted)}>
                  {statusMessage(status.value)}
                </p>
              </div>
              <Button
                variant={enabled ? "secondary" : "primary"}
                disabled={waiting}
                onClick={() => {
                  setCapturePreference(enabled ? "paused" : "enabled");
                }}
              >
                {actionLabel(enabled, mutation.waiting)}
              </Button>
            </div>
            {status.value.collector === "failed" && (
              <Button
                variant="secondary"
                disabled={waiting}
                onClick={() => {
                  retryCapture("retry");
                }}
              >
                {retry.waiting ? "Retrying..." : "Retry collector"}
              </Button>
            )}
          </section>
          {status.value.historyAvailability === "available" && (
            <ActivityHistoryPanel />
          )}
        </>
      )}
    </>
  );
}

const styles = stylex.create({
  card: {
    display: "flex",
    flexDirection: "column",
    gap: spacingVars[3],
    padding: spacingVars[4],
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colorVars.border,
    borderRadius: radiusVars.xl,
    backgroundColor: colorVars.card,
  },
  cardTitle: {
    marginBlock: 0,
    fontSize: fontSizeVars.md,
    fontWeight: fontWeightVars.medium,
  },
  muted: {
    marginBlock: 0,
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
  },
  setting: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacingVars[4],
  },
});
