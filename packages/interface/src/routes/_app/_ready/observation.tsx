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
import { createFileRoute } from "@tanstack/react-router";
import { Cause, Predicate } from "effect";
import { AsyncResult, Atom } from "effect/unstable/reactivity";

import { useScreenObservationAtoms } from "#/atoms/screen-observation-atoms.ts";
import { useInterfaceHost } from "#/platform/host.tsx";
import type {
  ScreenObservationAuthorizationRequiredError,
  ScreenObservationFailedError,
  ScreenObservationHistoryUnavailableError,
  ScreenObservationStatus,
  ScreenRecordingPermissionRequiredError,
} from "#/platform/screen-observation.ts";

export const Route = createFileRoute("/_app/_ready/observation")({
  component: RouteComponent,
});

const errorMessage = (
  error: ScreenObservationFailedError | ScreenRecordingPermissionRequiredError
): string =>
  Predicate.isTagged("platform/ScreenRecordingPermissionRequiredError")(error)
    ? "Allow screen recording for Recount in your system settings, then try again."
    : "Recount could not complete the screen observation request.";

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

  if (status.authorization === "signedOut") {
    return "Screen Capture will resume from this preference after sign-in.";
  }

  if (status.collector === "running") {
    return "Screen Capture is running locally on this device.";
  }

  if (status.collector === "failed") {
    return "The collector failed. Your enabled preference is still remembered.";
  }

  return "Screen Capture is starting.";
};

const activityErrorMessage = (
  error:
    | ScreenObservationFailedError
    | ScreenObservationAuthorizationRequiredError
    | ScreenObservationHistoryUnavailableError
): string => {
  if (
    Predicate.isTagged("platform/ScreenObservationAuthorizationRequiredError")(
      error
    )
  ) {
    return "Sign in to review Recorded Activity.";
  }

  if (
    Predicate.isTagged("platform/ScreenObservationHistoryUnavailableError")(
      error
    ) &&
    error.reason === "paused"
  ) {
    return "Recorded Activity is unavailable while capture is paused.";
  }

  return "The collector could not provide Recorded Activity.";
};

function ScreenObservationSettings() {
  const atoms = useScreenObservationAtoms();
  const status = useAtomValue(atoms.status);
  const [mutation, setCapturePreference] = useAtom(atoms.setCapturePreference);
  const [retry, retryCollector] = useAtom(atoms.retryCollector);
  const refreshStatus = useAtomRefresh(atoms.status);

  const checkStatus = () => {
    refreshStatus();
    setCapturePreference(Atom.Reset);
    retryCollector(Atom.Reset);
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
          <section {...stylex.props(styles.card)} aria-busy={mutation.waiting}>
            <div {...stylex.props(styles.setting)}>
              <div>
                <h2 {...stylex.props(styles.cardTitle)}>Observe my screen</h2>
                <p {...stylex.props(styles.muted)}>
                  {statusMessage(status.value)}
                </p>
              </div>
              <Button
                variant={
                  status.value.capturePreference === "enabled"
                    ? "secondary"
                    : "primary"
                }
                disabled={mutation.waiting}
                onClick={() => {
                  setCapturePreference(
                    status.value.capturePreference === "enabled"
                      ? "paused"
                      : "enabled"
                  );
                }}
              >
                {actionLabel(
                  status.value.capturePreference === "enabled",
                  mutation.waiting
                )}
              </Button>
            </div>
            {status.value.collector === "failed" && (
              <Button
                variant="secondary"
                disabled={retry.waiting}
                onClick={() => {
                  retryCollector("retry");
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

function ActivityHistoryPanel() {
  const atoms = useScreenObservationAtoms();
  const activity = useAtomValue(atoms.activitySummary);
  const refresh = useAtomRefresh(atoms.activitySummary);

  return AsyncResult.matchWithError(activity, {
    onInitial: () => (
      <section {...stylex.props(styles.card)} aria-busy="true">
        <p {...stylex.props(styles.muted)}>Loading Recorded Activity...</p>
      </section>
    ),
    onSuccess: (success) => {
      const summary = success.value;

      return (
        <section {...stylex.props(styles.card)}>
          <h2 {...stylex.props(styles.cardTitle)}>Recorded Activity</h2>
          {summary.apps.length === 0 ? (
            <p {...stylex.props(styles.muted)}>No activity found yet.</p>
          ) : (
            <ul {...stylex.props(styles.activityList)}>
              {summary.apps.map((app, index) => (
                <li key={`${app.name}-${index}`}>{app.name}</li>
              ))}
            </ul>
          )}
          <Button variant="secondary" onClick={refresh}>
            Refresh activity
          </Button>
        </section>
      );
    },
    onError: (
      error:
        | ScreenObservationFailedError
        | ScreenObservationAuthorizationRequiredError
        | ScreenObservationHistoryUnavailableError
    ) => (
      <section {...stylex.props(styles.card)} role="alert">
        <h2 {...stylex.props(styles.cardTitle)}>
          Recorded Activity unavailable
        </h2>
        <p {...stylex.props(styles.muted)}>{activityErrorMessage(error)}</p>
        <Button variant="secondary" onClick={refresh}>
          Try again
        </Button>
      </section>
    ),
    onDefect: () => (
      <section {...stylex.props(styles.card)} role="alert">
        <p {...stylex.props(styles.muted)}>
          Recorded Activity encountered an unexpected problem.
        </p>
      </section>
    ),
  });
}

function ObservationError({
  result,
  checkStatus,
}: {
  readonly result: AsyncResult.AsyncResult<
    unknown,
    ScreenObservationFailedError | ScreenRecordingPermissionRequiredError
  >;
  readonly checkStatus: () => void;
}) {
  return AsyncResult.matchWithError(result, {
    onInitial: () => null,
    onSuccess: () => null,
    onError: (
      error:
        | ScreenObservationFailedError
        | ScreenRecordingPermissionRequiredError,
      failure: AsyncResult.Failure<unknown, unknown>
    ) => (
      <section {...stylex.props(styles.card)} role="alert">
        <h2 {...stylex.props(styles.cardTitle)}>
          Could not complete the request
        </h2>
        <p {...stylex.props(styles.muted)}>{errorMessage(error)}</p>
        <Button
          onClick={checkStatus}
          variant="secondary"
          disabled={failure.waiting}
        >
          {failure.waiting ? "Checking..." : "Check status"}
        </Button>
      </section>
    ),
    onDefect: (_defect, failure: AsyncResult.Failure<unknown, unknown>) =>
      Cause.hasInterruptsOnly(failure.cause) ? (
        <section {...stylex.props(styles.card)}>
          <Button onClick={checkStatus}>Check status</Button>
        </section>
      ) : (
        <section {...stylex.props(styles.card)} role="alert">
          <h2 {...stylex.props(styles.cardTitle)}>
            Screen observation encountered an unexpected problem
          </h2>
          <p {...stylex.props(styles.muted)}>
            You can keep using Recount. Restart the app to try restoring screen
            observation.
          </p>
        </section>
      ),
  });
}

function RouteComponent() {
  const { screenObservation } = useInterfaceHost();

  return (
    <main {...stylex.props(styles.page)}>
      <div {...stylex.props(styles.content)}>
        <p {...stylex.props(styles.eyebrow)}>Desktop settings</p>
        <h1 {...stylex.props(styles.title)}>Screen observation</h1>
        <p {...stylex.props(styles.description)}>
          Recount can observe on-screen activity locally to help reconstruct
          your work.
        </p>
        {screenObservation.kind === "supported" ? (
          <ScreenObservationSettings />
        ) : (
          <section {...stylex.props(styles.card)}>
            <h2 {...stylex.props(styles.cardTitle)}>Desktop app required</h2>
            <p {...stylex.props(styles.muted)}>
              Screen observation is available in the Recount desktop app.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}

const styles = stylex.create({
  page: {
    minHeight: "100svh",
    padding: spacingVars[6],
  },
  content: {
    width: "100%",
    maxWidth: "640px",
    marginInline: "auto",
  },
  eyebrow: {
    marginBlock: 0,
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.semibold,
    textTransform: "uppercase",
  },
  title: {
    marginBlockStart: spacingVars[2],
    marginBlockEnd: 0,
    fontSize: fontSizeVars.lg,
    fontWeight: fontWeightVars.semibold,
  },
  description: {
    marginBlockStart: spacingVars[2],
    marginBlockEnd: spacingVars[6],
    color: colorVars.mutedForeground,
  },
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
  setting: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacingVars[4],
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
  activityList: {
    marginBlock: 0,
    paddingInlineStart: spacingVars[6],
  },
});
