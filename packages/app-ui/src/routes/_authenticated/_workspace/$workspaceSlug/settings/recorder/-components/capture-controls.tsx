import { Button } from "@recount/ui/button";
import { Spinner } from "@recount/ui/spinner";
import { StatusDot } from "@recount/ui/status-dot";
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Match } from "effect";
import { AsyncResult } from "effect/reactivity";

import type {
  RecordedActivityFailedError,
  RecordedActivityStatus,
} from "#host/recorded-activity.ts";

import {
  SettingsGroup,
  SettingsGroupRow,
} from "../../-components/settings-group.tsx";
import { SettingsSection } from "../../-components/settings-section.tsx";
import { RecordedActivityHistoryPanel } from "./recorded-activity-history-panel.tsx";
import { useCaptureControls } from "./use-capture-controls.ts";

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
          const isEnabled = captureStatus.captureEnabled;

          return (
            <>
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
                        {Match.value(captureStatus.capture).pipe(
                          Match.when({ phase: "stopped" }, () => (
                            <>
                              <StatusDot state="neutral" />
                              Capture is stopped.
                            </>
                          )),
                          Match.when({ phase: "starting" }, () => (
                            <>
                              <StatusDot state="warning" />
                              Starting...
                            </>
                          )),
                          Match.when({ phase: "ready" }, () => (
                            <>
                              <StatusDot state="success" />
                              Ready locally on this device.
                            </>
                          )),
                          Match.when(
                            { phase: "failed", reason: "permissionRequired" },
                            () => (
                              <>
                                <StatusDot state="destructive" />
                                Allow screen recording for Recount in your
                                system settings, then try again.
                              </>
                            )
                          ),
                          Match.when(
                            { phase: "failed", reason: "unavailable" },
                            () => (
                              <>
                                <StatusDot state="destructive" />
                                Capture could not start or stopped unexpectedly.
                                Try again.
                              </>
                            )
                          ),
                          Match.exhaustive
                        )}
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
              {captureStatus.historyAvailability === "available" && (
                <SettingsSection title="Recorded Activity">
                  <RecordedActivityHistoryPanel />
                </SettingsSection>
              )}
            </>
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

function ActionError({
  result,
}: {
  result: AsyncResult.AsyncResult<
    RecordedActivityStatus,
    RecordedActivityFailedError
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
            "host/RecordedActivityFailedError": () => (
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
