import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Predicate } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import { useScreenObservationAtoms } from "#/atoms/screen-observation-atoms.ts";
import type {
  ScreenObservationFailedError,
  ScreenObservationHistoryUnavailableError,
} from "#/platform/screen-observation.ts";

const activityErrorMessage = (
  error: ScreenObservationFailedError | ScreenObservationHistoryUnavailableError
): string => {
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

export function ActivityHistoryPanel() {
  const atoms = useScreenObservationAtoms();
  const activity = useAtomValue(atoms.activitySummary);
  const refresh = useAtomRefresh(atoms.activitySummary);

  return AsyncResult.matchWithError(activity, {
    onInitial: () => (
      <section {...stylex.props(styles.card)} aria-busy="true">
        <p {...stylex.props(styles.muted)}>Loading Recorded Activity...</p>
      </section>
    ),
    onSuccess: (success) => (
      <section {...stylex.props(styles.card)}>
        <h2 {...stylex.props(styles.cardTitle)}>Recorded Activity</h2>
        {success.value.apps.length === 0 ? (
          <p {...stylex.props(styles.muted)}>No activity found yet.</p>
        ) : (
          <ul {...stylex.props(styles.activityList)}>
            {success.value.apps.map((app, index) => (
              <li key={`${app.name}-${index}`}>{app.name}</li>
            ))}
          </ul>
        )}
        <Button variant="secondary" onClick={refresh}>
          Refresh activity
        </Button>
      </section>
    ),
    onError: (error) => (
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
  activityList: { marginBlock: 0, paddingInlineStart: spacingVars[6] },
});
