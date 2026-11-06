import { Button } from "@recount/ui/button";
import { Spinner } from "@recount/ui/spinner";
import { StatusDot } from "@recount/ui/status-dot";
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { AsyncResult } from "effect/reactivity";

import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import { CaptureStatus } from "#host/recorded-activity.ts";
import type { RecordedActivityStatus } from "#host/recorded-activity.ts";

import { useCaptureControls } from "./use-capture-controls.ts";

const styles = stylex.create({
  error: {
    color: $color.destructive,
    display: "block",
    marginBlockStart: $spacing[2],
  },
  statusLine: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
});

export function CaptureControls() {
  const {
    captureStatusResult,
    updateCaptureResult,
    retryStartupResult,
    isActionPending,
    showRetryCapture,
    setCaptureEnabled,
    retryCapture,
    refreshCaptureStatus,
  } = useCaptureControls();

  return (
    <SettingsSection title="Screen capture">
      {AsyncResult.match(captureStatusResult, {
        onInitial: () => (
          <output aria-label="Checking Screen Capture status">
            <Spinner size="sm" />
          </output>
        ),
        onSuccess: ({ value: captureStatus }) => {
          const isEnabled = captureStatus.isCaptureEnabled;

          return (
            <SettingsGroup>
              <SettingsGroupRow
                label="Screen Capture"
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
                  disabled={
                    updateCaptureResult.waiting ||
                    (!isEnabled && retryStartupResult.waiting)
                  }
                  onClick={() => {
                    setCaptureEnabled(!isEnabled);
                  }}
                >
                  {isEnabled ? "Disable" : "Enable"}
                </Button>
              </SettingsGroupRow>
              <SettingsGroupRow
                label="Capture status"
                description={
                  <>
                    <span {...stylex.props(styles.statusLine)}>
                      {CaptureStatus.match(captureStatus.capture, {
                        Stopped: () => (
                          <>
                            <StatusDot state="neutral" />
                            Capture is stopped.
                          </>
                        ),
                        Starting: () => (
                          <>
                            <StatusDot state="warning" />
                            Starting...
                          </>
                        ),
                        Ready: () => (
                          <>
                            <StatusDot state="success" />
                            Ready locally on this device.
                          </>
                        ),
                        Failed: ({ reason }) =>
                          reason === "permissionRequired" ? (
                            <>
                              <StatusDot state="destructive" />
                              Allow screen recording for Recount in your system
                              settings, then try again.
                            </>
                          ) : (
                            <>
                              <StatusDot state="destructive" />
                              Capture could not start or stopped unexpectedly.
                              Try again.
                            </>
                          ),
                      })}
                    </span>
                    <ActionError result={retryStartupResult} />
                  </>
                }
              >
                {showRetryCapture && (
                  <Button
                    variant="secondary"
                    disabled={isActionPending}
                    onClick={retryCapture}
                  >
                    {retryStartupResult.waiting
                      ? "Retrying..."
                      : "Retry capture"}
                  </Button>
                )}
              </SettingsGroupRow>
            </SettingsGroup>
          );
        },
        onFailure: () => (
          <SettingsGroup>
            <SettingsGroupRow
              label="Screen Capture"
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

interface ActionErrorProps {
  result: AsyncResult.AsyncResult<RecordedActivityStatus>;
}

function ActionError({ result }: ActionErrorProps) {
  if (result.waiting || !AsyncResult.isFailure(result)) {
    return null;
  }

  return (
    <span role="alert" {...stylex.props(styles.error)}>
      Could not complete the request. Try again or restart Recount.
    </span>
  );
}
