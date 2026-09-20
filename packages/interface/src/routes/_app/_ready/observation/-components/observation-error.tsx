import { Button } from "@recount/ui/button";
import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Cause, Predicate } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import type {
  ScreenObservationFailedError,
  ScreenRecordingPermissionRequiredError,
} from "#/platform/screen-observation.ts";

const errorMessage = (
  error: ScreenObservationFailedError | ScreenRecordingPermissionRequiredError
): string =>
  Predicate.isTagged("platform/ScreenRecordingPermissionRequiredError")(error)
    ? "Allow screen recording for Recount in your system settings, then try again."
    : "Recount could not complete the screen observation request.";

export function ObservationError({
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
    onError: (error, failure) => (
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
    onDefect: (_defect, failure) =>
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
});
