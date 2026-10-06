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
import { Match } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  formatLocalDateTime,
  formatMinutes,
} from "#lib/utils/date-time-format.ts";

import { useRecordedActivitySummary } from "./use-recorded-activity.ts";

export function RecordedActivityHistoryPanel() {
  const { recordedActivitySummary, refresh } = useRecordedActivitySummary();

  return AsyncResult.matchWithError(recordedActivitySummary, {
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
          <time dateTime={summary.timeRange.start}>
            {formatLocalDateTime(summary.timeRange.start)}
          </time>
          {" – "}
          <time dateTime={summary.timeRange.end}>
            {formatLocalDateTime(summary.timeRange.end)}
          </time>
          {" (local time)"}
        </p>
        <dl {...stylex.props(styles.stats)}>
          <div>
            <dt {...stylex.props(styles.muted)}>Estimated active time</dt>
            <dd {...stylex.props(styles.statValue)}>
              {formatMinutes(summary.estimatedActiveMinutes)}
            </dd>
          </div>
          <div>
            <dt {...stylex.props(styles.muted)}>Captured frames</dt>
            <dd {...stylex.props(styles.statValue)}>
              {summary.frameCount.toLocaleString()}
            </dd>
          </div>
          <div>
            <dt {...stylex.props(styles.muted)}>Apps</dt>
            <dd {...stylex.props(styles.statValue)}>{summary.apps.length}</dd>
          </div>
        </dl>
        {summary.frameCount === 0 &&
        summary.apps.length === 0 &&
        summary.windows.length === 0 ? (
          <AppEmptyState
            title="No recorded screen activity in this time range"
            description="Recorded Activity will appear here after Screen Capture has been running."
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
                          {app.frameCount.toLocaleString()} frames
                        </span>
                      </div>
                      <p {...stylex.props(styles.muted)}>
                        First seen{" "}
                        <time dateTime={app.firstSeen}>
                          {formatLocalDateTime(app.firstSeen)}
                        </time>
                        {" · Last seen "}
                        <time dateTime={app.lastSeen}>
                          {formatLocalDateTime(app.lastSeen)}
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
                      key={`${window.appName}-${window.windowName}-${window.browserUrl}-${index}`}
                      {...stylex.props(styles.item)}
                    >
                      <div {...stylex.props(styles.itemHeading)}>
                        <span {...stylex.props(styles.name)}>
                          {window.windowName || "Untitled window"}
                        </span>
                        <span {...stylex.props(styles.muted)}>
                          {formatMinutes(window.minutes)} estimated ·{" "}
                          {window.frameCount.toLocaleString()} frames
                        </span>
                      </div>
                      <p {...stylex.props(styles.muted)}>{window.appName}</p>
                      {window.browserUrl && (
                        <p {...stylex.props(styles.muted)}>
                          {window.browserUrl}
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
        <p {...stylex.props(styles.muted)}>
          {Match.valueTags(error, {
            "platform/RecordedActivityFailedError": () =>
              "Recorded Activity could not be read from the local recorder.",
            "platform/RecordedActivityHistoryUnavailableError": ({ reason }) =>
              reason === "disabled"
                ? "Recorded Activity is unavailable while capture is disabled."
                : "Recorded Activity could not be read from the local recorder.",
          })}
        </p>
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
    fontSize: fontSizeVars.sm,
  },
  cardTitle: {
    fontSize: fontSizeVars.md,
    fontWeight: fontWeightVars.medium,
  },
  muted: {
    color: colorVars.mutedForeground,
  },
  loading: {
    gap: spacingVars[2],
    alignItems: "center",
    display: "flex",
  },
  stats: {
    gap: spacingVars[6],
    display: "flex",
    flexWrap: "wrap",
  },
  statValue: {
    fontWeight: fontWeightVars.medium,
    marginBlockStart: spacingVars[1],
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
    fontWeight: fontWeightVars.medium,
  },
  activityList: {
    gap: spacingVars[3],
    display: "flex",
    flexDirection: "column",
    listStyleType: "none",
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
    fontWeight: fontWeightVars.medium,
  },
});
