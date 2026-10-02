import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Spinner } from "@recount/ui/spinner";
import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Option, Predicate } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import { useScreenObservationAtoms } from "#atoms/screen-observation.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import type {
  ScreenObservationFailedError,
  ScreenObservationHistoryUnavailableError,
} from "#platform/screen-observation.ts";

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

  return "Screenpipe could not provide Recorded Activity.";
};

const formatTimestamp = (timestamp: string) =>
  DateTime.make(timestamp).pipe(
    Option.map((date) =>
      DateTime.formatLocal(date, { dateStyle: "medium", timeStyle: "short" })
    ),
    Option.getOrElse(() => timestamp)
  );

const formatMinutes = (minutes: number) =>
  `${minutes.toLocaleString(undefined, { maximumFractionDigits: 1 })} min`;

export function ActivityHistoryPanel() {
  const atoms = useScreenObservationAtoms();
  const activity = useAtomValue(atoms.activitySummary);
  const refresh = useAtomRefresh(atoms.activitySummary);

  return AsyncResult.matchWithError(activity, {
    onInitial: () => (
      <section {...stylex.props(styles.card)} aria-busy="true">
        <div {...stylex.props(styles.loading)}>
          <Spinner size="sm" />
          <p {...stylex.props(styles.muted)}>Loading recorded activity...</p>
        </div>
      </section>
    ),
    onSuccess: ({ value: summary, waiting }) => (
      <section {...stylex.props(styles.card)} aria-busy={waiting}>
        <p {...stylex.props(styles.muted)}>
          <time dateTime={summary.time_range.start}>
            {formatTimestamp(summary.time_range.start)}
          </time>
          {" – "}
          <time dateTime={summary.time_range.end}>
            {formatTimestamp(summary.time_range.end)}
          </time>
          {" (local time)"}
        </p>
        <dl {...stylex.props(styles.stats)}>
          <div>
            <dt {...stylex.props(styles.muted)}>Estimated active time</dt>
            <dd {...stylex.props(styles.statValue)}>
              {formatMinutes(summary.total_active_minutes)}
            </dd>
          </div>
          <div>
            <dt {...stylex.props(styles.muted)}>Captured frames</dt>
            <dd {...stylex.props(styles.statValue)}>
              {summary.total_frames.toLocaleString()}
            </dd>
          </div>
          <div>
            <dt {...stylex.props(styles.muted)}>Apps</dt>
            <dd {...stylex.props(styles.statValue)}>{summary.apps.length}</dd>
          </div>
        </dl>
        {summary.total_frames === 0 &&
        summary.apps.length === 0 &&
        summary.windows.length === 0 ? (
          <AppEmptyState
            title="No recorded screen activity in this time range"
            description="Activity will appear here after screen observation has been running."
          />
        ) : (
          <>
            {summary.apps.length > 0 && (
              <div {...stylex.props(styles.group)}>
                <h3 {...stylex.props(styles.cardTitle)}>Apps observed</h3>
                <ul {...stylex.props(styles.activityList)}>
                  {summary.apps.map((app, index) => (
                    <li
                      key={`${app.name}-${index}`}
                      {...stylex.props(styles.item)}
                    >
                      <div {...stylex.props(styles.itemHeading)}>
                        <span {...stylex.props(styles.name)}>{app.name}</span>
                        <span {...stylex.props(styles.muted)}>
                          {formatMinutes(app.minutes)} estimated ·{" "}
                          {app.frame_count.toLocaleString()} frames
                        </span>
                      </div>
                      <p {...stylex.props(styles.muted)}>
                        First seen{" "}
                        <time dateTime={app.first_seen}>
                          {formatTimestamp(app.first_seen)}
                        </time>
                        {" · Last seen "}
                        <time dateTime={app.last_seen}>
                          {formatTimestamp(app.last_seen)}
                        </time>
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {summary.windows.length > 0 && (
              <details {...stylex.props(styles.group)}>
                <summary {...stylex.props(styles.detailsSummary)}>
                  Window details ({summary.windows.length})
                </summary>
                <ul {...stylex.props(styles.activityList)}>
                  {summary.windows.map((window, index) => (
                    <li
                      key={`${window.app_name}-${window.window_name}-${window.browser_url}-${index}`}
                      {...stylex.props(styles.item)}
                    >
                      <div {...stylex.props(styles.itemHeading)}>
                        <span {...stylex.props(styles.name)}>
                          {window.window_name || "Untitled window"}
                        </span>
                        <span {...stylex.props(styles.muted)}>
                          {formatMinutes(window.minutes)} estimated ·{" "}
                          {window.frame_count.toLocaleString()} frames
                        </span>
                      </div>
                      <p {...stylex.props(styles.muted)}>{window.app_name}</p>
                      {window.browser_url && (
                        <p {...stylex.props(styles.muted, styles.url)}>
                          {window.browser_url}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
        <Button variant="secondary" onClick={refresh} disabled={waiting}>
          {waiting ? "Refreshing activity..." : "Refresh activity"}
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
  loading: {
    gap: spacingVars[2],
    alignItems: "center",
    display: "flex",
  },
  stats: {
    gap: spacingVars[6],
    marginBlock: 0,
    display: "flex",
    flexWrap: "wrap",
  },
  statValue: {
    fontWeight: fontWeightVars.medium,
    marginBlockStart: spacingVars[1],
    marginInlineStart: 0,
  },
  group: {
    gap: spacingVars[2],
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  detailsSummary: {
    paddingBlock: spacingVars[2],
    cursor: "pointer",
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
  },
  activityList: {
    gap: spacingVars[3],
    marginBlock: 0,
    display: "flex",
    flexDirection: "column",
    listStyleType: "none",
    paddingInlineStart: 0,
  },
  item: {
    gap: spacingVars[1],
    display: "flex",
    flexDirection: "column",
    overflowWrap: "anywhere",
  },
  itemHeading: {
    alignItems: "baseline",
    columnGap: spacingVars[3],
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacingVars[1],
  },
  name: {
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
  },
  url: { overflowWrap: "anywhere" },
});
