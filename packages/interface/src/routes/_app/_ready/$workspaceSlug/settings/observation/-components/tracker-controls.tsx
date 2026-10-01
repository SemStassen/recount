import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Spinner } from "@recount/ui/spinner";
import { StatusDot } from "@recount/ui/status-dot";
import type { StatusDotProps } from "@recount/ui/status-dot";
import { spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { AsyncResult, Atom } from "effect/unstable/reactivity";

import { useScreenObservationAtoms } from "#atoms/screen-observation.ts";
import type { ScreenObservationStatus } from "#platform/screen-observation.ts";

import {
  SettingsGroup,
  SettingsGroupRow,
} from "../../-components/settings-group.tsx";
import { SettingsSection } from "../../-components/settings-section.tsx";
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
      {(AsyncResult.isInitial(status) || AsyncResult.isSuccess(status)) && (
        <SettingsSection title="Screen capture">
          <SettingsGroup aria-busy={AsyncResult.isInitial(status) || waiting}>
            {AsyncResult.isInitial(status) && (
              <SettingsGroupRow
                label="Observe my screen"
                description="Checking screen observation..."
              >
                <Spinner size="sm" />
              </SettingsGroupRow>
            )}
            {AsyncResult.isSuccess(status) && (
              <SettingsGroupRow
                label="Observe my screen"
                description={
                  <span {...stylex.props(styles.statusLine)}>
                    <StatusDot state={statusState(status.value)} />
                    {statusMessage(status.value)}
                  </span>
                }
              >
                <Button
                  variant={enabled ? "secondary" : "primary"}
                  disabled={waiting}
                  onClick={() => {
                    setCapturePreference(enabled ? "paused" : "enabled");
                  }}
                >
                  {actionLabel(enabled, mutation.waiting)}
                </Button>
              </SettingsGroupRow>
            )}
            {AsyncResult.isSuccess(status) &&
              status.value.collector === "failed" && (
                <SettingsGroupRow
                  label="Collector"
                  description="Try starting screen capture again."
                >
                  <Button
                    variant="secondary"
                    disabled={waiting}
                    onClick={() => {
                      retryCapture("retry");
                    }}
                  >
                    {retry.waiting ? "Retrying..." : "Retry collector"}
                  </Button>
                </SettingsGroupRow>
              )}
          </SettingsGroup>
        </SettingsSection>
      )}
      {AsyncResult.isSuccess(status) &&
        status.value.historyAvailability === "available" && (
          <SettingsSection title="Recorded Activity">
            <ActivityHistoryPanel />
          </SettingsSection>
        )}
    </>
  );
}

const styles = stylex.create({
  statusLine: {
    gap: spacingVars[2],
    alignItems: "center",
    display: "flex",
  },
});
