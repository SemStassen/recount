import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Spinner } from "@recount/ui/spinner";
import { StatusDot } from "@recount/ui/status-dot";
import { colorVars, spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Match } from "effect";
import { AsyncResult, Atom } from "effect/unstable/reactivity";

import { useScreenObservationAtoms } from "#atoms/screen-observation.ts";
import type {
  ScreenObservationFailedError,
  ScreenObservationStatus,
  ScreenRecordingPermissionRequiredError,
} from "#platform/screen-observation.ts";

import {
  SettingsGroup,
  SettingsGroupRow,
} from "../../-components/settings-group.tsx";
import { SettingsSection } from "../../-components/settings-section.tsx";
import { ActivityHistoryPanel } from "./activity-history-panel.tsx";

export function TrackerControls() {
  const atoms = useScreenObservationAtoms();

  const captureStatusResult = useAtomValue(atoms.captureStatus);

  const [updateCaptureResult, setCapturePreference] = useAtom(
    atoms.setCapturePreference
  );

  const [retryStartupResult, retryScreenpipeStartup] = useAtom(
    atoms.retryScreenpipeStartup
  );

  const refreshCaptureStatus = useAtomRefresh(atoms.captureStatus);

  const isActionPending =
    updateCaptureResult.waiting || retryStartupResult.waiting;

  return (
    <SettingsSection title="Screen capture">
      {AsyncResult.match(captureStatusResult, {
        onInitial: () => (
          <output aria-label="Checking Screen Capture status">
            <Spinner size="sm" />
          </output>
        ),
        onSuccess: ({ value: captureStatus }) => {
          const isEnabled = captureStatus.capturePreference === "enabled";

          const showRetryStartup =
            captureStatus.screenpipeState === "failed" ||
            AsyncResult.isFailure(retryStartupResult) ||
            retryStartupResult.waiting;

          return (
            <>
              <SettingsGroup>
                <SettingsGroupRow
                  label="Observe my screen"
                  description={
                    <>
                      <div>
                        <StatusDot state={isEnabled ? "success" : "neutral"} />
                        {isEnabled ? "Enabled" : "Disabled"}
                      </div>
                      <ActionError result={updateCaptureResult} />
                    </>
                  }
                >
                  <Button
                    variant="ghost"
                    disabled={isActionPending}
                    onClick={() => {
                      retryScreenpipeStartup(Atom.Reset);
                      setCapturePreference(isEnabled ? "paused" : "enabled");
                    }}
                  >
                    {isEnabled ? "Disable" : "Enable"}
                  </Button>
                </SettingsGroupRow>
                <SettingsGroupRow
                  label="Screenpipe"
                  description={
                    <>
                      <span {...stylex.props(styles.statusLine)}>
                        {Match.value(captureStatus.screenpipeState).pipe(
                          Match.when("stopped", () => (
                            <>
                              <StatusDot state="neutral" />
                              Stopped. Recorded Activity is unavailable while
                              Screenpipe is stopped.
                            </>
                          )),
                          Match.when("starting", () => (
                            <>
                              <StatusDot state="warning" />
                              Starting...
                            </>
                          )),
                          Match.when("running", () => (
                            <>
                              <StatusDot state="success" />
                              Running locally on this device.
                            </>
                          )),
                          Match.when("failed", () => (
                            <>
                              <StatusDot state="destructive" />
                              Failed. Try starting Screenpipe again.
                            </>
                          )),
                          Match.exhaustive
                        )}
                      </span>
                      <ActionError result={retryStartupResult} />
                    </>
                  }
                >
                  {showRetryStartup && (
                    <Button
                      variant="secondary"
                      disabled={isActionPending}
                      onClick={() => {
                        setCapturePreference(Atom.Reset);
                        retryScreenpipeStartup("retry");
                      }}
                    >
                      {retryStartupResult.waiting
                        ? "Retrying..."
                        : "Retry startup"}
                    </Button>
                  )}
                </SettingsGroupRow>
              </SettingsGroup>
              {captureStatus.historyAvailability === "available" && (
                <SettingsSection title="Recorded Activity">
                  <ActivityHistoryPanel />
                </SettingsSection>
              )}
            </>
          );
        },
        onFailure: () => (
          <SettingsGroup>
            <SettingsGroupRow
              label="Observe my screen"
              description={
                <span role="alert">Could not check Screen Capture status.</span>
              }
            >
              <Button
                variant="ghost"
                disabled={captureStatusResult.waiting || isActionPending}
                onClick={refreshCaptureStatus}
              >
                {captureStatusResult.waiting ? "Checking..." : "Check status"}
              </Button>
            </SettingsGroupRow>
          </SettingsGroup>
        ),
      })}
    </SettingsSection>
  );
}

function ActionError({
  result,
}: {
  result: AsyncResult.AsyncResult<
    ScreenObservationStatus,
    ScreenObservationFailedError | ScreenRecordingPermissionRequiredError
  >;
}) {
  if (result.waiting) {
    return null;
  }

  return AsyncResult.matchWithError(result, {
    onInitial: () => null,
    onSuccess: () => null,
    onError: (error) => (
      <span role="alert" {...stylex.props(styles.error)}>
        {Match.value(error).pipe(
          Match.tagsExhaustive({
            "platform/ScreenRecordingPermissionRequiredError": () => (
              <>
                Allow screen recording for Recount in your system settings, then
                try again.
              </>
            ),
            "platform/ScreenObservationFailedError": () => (
              <>Could not complete the request. Try again.</>
            ),
          })
        )}
      </span>
    ),
    onDefect: () => (
      <span role="alert" {...stylex.props(styles.error)}>
        An unexpected problem occurred. Try again or restart Recount.
      </span>
    ),
  });
}

const styles = stylex.create({
  error: {
    color: colorVars.destructive,
    display: "block",
    marginBlockStart: spacingVars[2],
  },
  statusLine: {
    gap: spacingVars[2],
    alignItems: "center",
    display: "flex",
  },
});
