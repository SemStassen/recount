import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Spinner } from "@recount/ui/spinner";
import { StatusDot } from "@recount/ui/status-dot";
import type { StatusDotProps } from "@recount/ui/status-dot";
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

const statusState = (
  status: ScreenObservationStatus
): NonNullable<StatusDotProps["state"]> => {
  if (status.capturePreference === "paused") {
    return "neutral";
  }

  if (status.collector === "running") {
    return "success";
  }

  if (status.collector === "failed") {
    return "destructive";
  }

  return "warning";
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
          <div {...stylex.props(styles.statusLine)}>
            <Spinner size="sm" />
            <p {...stylex.props(styles.muted)}>
              Checking screen observation...
            </p>
          </div>
        </section>
      )}
      {AsyncResult.isSuccess(status) && (
        <>
          <section {...stylex.props(styles.card)} aria-busy={waiting}>
            <div {...stylex.props(styles.setting)}>
              <div>
                <h2 {...stylex.props(styles.cardTitle)}>Observe my screen</h2>
                <div {...stylex.props(styles.statusLine)}>
                  <StatusDot state={statusState(status.value)} />
                  <p {...stylex.props(styles.muted)}>
                    {statusMessage(status.value)}
                  </p>
                </div>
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
    padding: spacingVars[4],
    borderColor: colorVars.border,
    borderRadius: radiusVars.xl,
    borderStyle: "solid",
    borderWidth: 1,
    gap: spacingVars[3],
    backgroundColor: colorVars.card,
    display: "flex",
    flexDirection: "column",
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
    gap: spacingVars[4],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
  },
  statusLine: {
    gap: spacingVars[2],
    alignItems: "center",
    display: "flex",
  },
});
