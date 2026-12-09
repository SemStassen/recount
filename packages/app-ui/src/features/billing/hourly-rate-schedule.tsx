import { useAtomValue } from "@effect/atom-react";
import type { HourlyRate } from "@recount/domain/billing";
import {
  effectiveHourlyRateAt,
  hourlyRatesForTarget,
  HourlyRateTarget,
  nextHourlyRateChange,
  ownHourlyRateAt,
} from "@recount/domain/billing";
import { calendarDateInZone } from "@recount/kernel";
import type { CalendarDate, ClientId } from "@recount/kernel";
import { Badge } from "@recount/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@recount/ui/card";
import { Icons } from "@recount/ui/icons";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Equal, Option } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { ActionMenu } from "#action/action-menu.tsx";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { formatDay } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import {
  createHourlyRateAction,
  hourlyRateActions,
} from "./hourly-rate-actions.ts";

const styles = stylex.create({
  root: {
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
  },
  summaryHeader: {
    gap: $spacing[4],
    alignItems: "flex-start",
    display: "flex",
    justifyContent: "space-between",
  },
  summaryMain: {
    gap: $spacing[1.5],
    display: "flex",
    flexDirection: "column",
  },
  rateValue: {
    fontSize: $fontSize["2xl"],
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.semibold,
    lineHeight: 1.2,
  },
  rateEmpty: {
    color: $color.mutedForeground,
    fontSize: $fontSize.lg,
    fontWeight: $fontWeight.medium,
  },
  source: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  upcomingBadge: {
    alignSelf: "flex-start",
    marginTop: $spacing[1],
  },
  historyList: {
    display: "flex",
    flexDirection: "column",
  },
  historyRow: {
    gap: $spacing[3],
    paddingBlock: $spacing[2.5],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: {
      default: 1,
      ":first-child": 0,
    },
  },
  historyRowInfo: {
    gap: $spacing[2.5],
    alignItems: "center",
    display: "flex",
    minWidth: 0,
  },
  historyRowMeta: {
    gap: $spacing[0.5],
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  historyAmount: {
    fontSize: $fontSize.sm,
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.medium,
  },
  historyAmountInherited: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  historyDate: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
  historyRowEnd: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
  },
});

function resolveSourceLabel({
  target,
  clientId,
  hourlyRates,
  clients,
  today,
}: {
  readonly target: HourlyRateTarget;
  readonly clientId: ClientId | null;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly clients: ReadonlyArray<{
    readonly id: ClientId;
    readonly name: string;
  }>;
  readonly today: CalendarDate;
}): string {
  const workspaceTarget = HourlyRateTarget.cases.Workspace.make({});

  return HourlyRateTarget.match(target, {
    Workspace: () =>
      ownHourlyRateAt(hourlyRates, target, today) === null
        ? "No default rate set"
        : "Workspace default rate",
    Client: () => {
      if (ownHourlyRateAt(hourlyRates, target, today) !== null) {
        return "Set on this client";
      }

      if (ownHourlyRateAt(hourlyRates, workspaceTarget, today) !== null) {
        return "Inherited from workspace default";
      }

      return "No rate set";
    },
    Project: () => {
      if (ownHourlyRateAt(hourlyRates, target, today) !== null) {
        return "Set on this project";
      }

      if (clientId !== null) {
        const clientTarget = HourlyRateTarget.cases.Client.make({ clientId });

        if (ownHourlyRateAt(hourlyRates, clientTarget, today) !== null) {
          const clientName =
            clients.find((client) => client.id === clientId)?.name ?? "client";

          return `Inherited from ${clientName}`;
        }
      }

      if (ownHourlyRateAt(hourlyRates, workspaceTarget, today) !== null) {
        return "Inherited from workspace default";
      }

      return "No rate set";
    },
  });
}

function resolveEntryStatus(
  entry: HourlyRate,
  activeEntry: HourlyRate | undefined,
  today: CalendarDate
): "Upcoming" | "Current" | "Past" {
  if (entry.effectiveFrom !== null && entry.effectiveFrom > today) {
    return "Upcoming";
  }

  if (
    activeEntry !== undefined &&
    Equal.equals(entry.effectiveFrom, activeEntry.effectiveFrom)
  ) {
    return "Current";
  }

  return "Past";
}

export interface HourlyRateScheduleProps {
  readonly target: HourlyRateTarget;
  readonly clientId?: ClientId | null;
}

export function HourlyRateSchedule({
  target,
  clientId = null,
}: HourlyRateScheduleProps) {
  const workspace = useWorkspace();
  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const viewableBilling = useWorkspaceQuerySuspense(getViewableBillingQuery);
  const clients = useWorkspaceQuerySuspense(listClientsQuery);

  if (Option.isNone(viewableBilling)) {
    return null;
  }

  const { settings, hourlyRates } = viewableBilling.value;
  const moneyFormat = makeMoneyFormat(settings.currency);
  const today = calendarDateInZone(nowUtc, workspace.timeZone);

  const activeRate = effectiveHourlyRateAt(
    hourlyRates,
    HourlyRateTarget.match(target, {
      Workspace: () => ({ projectId: null, clientId }),
      Client: ({ clientId: targetClientId }) => ({
        projectId: null,
        clientId: targetClientId,
      }),
      Project: ({ projectId }) => ({ projectId, clientId }),
    }),
    today
  );

  const isWorkspaceTarget = HourlyRateTarget.isAnyOf(["Workspace"])(target);

  const sourceLabel = resolveSourceLabel({
    target,
    clientId,
    hourlyRates,
    clients,
    today,
  });

  const nextChange = nextHourlyRateChange(hourlyRates, target, today);
  const entries = hourlyRatesForTarget(hourlyRates, target);

  const activeEntry = entries.findLast(
    ({ effectiveFrom }) => effectiveFrom === null || effectiveFrom <= today
  );

  const reversedEntries = entries.toReversed();

  return (
    <div {...stylex.props(styles.root)}>
      <Card>
        <CardContent>
          <div {...stylex.props(styles.summaryHeader)}>
            <div {...stylex.props(styles.summaryMain)}>
              {activeRate === null ? (
                <span {...stylex.props(styles.rateEmpty)}>No rate set</span>
              ) : (
                <span {...stylex.props(styles.rateValue)}>
                  {moneyFormat.format(activeRate)} / hour
                </span>
              )}
              <span {...stylex.props(styles.source)}>{sourceLabel}</span>
              {nextChange !== null && nextChange.effectiveFrom !== null && (
                <Badge variant="secondary" xstyle={styles.upcomingBadge}>
                  {nextChange.amount === null
                    ? `${isWorkspaceTarget ? "Cleared" : "Inherited"} from ${formatDay(nextChange.effectiveFrom)}`
                    : `${moneyFormat.formatHourlyRate(nextChange.amount)} from ${formatDay(nextChange.effectiveFrom)}`}
                </Badge>
              )}
            </div>
            <ActionButton
              action={createHourlyRateAction}
              subject={{
                target,
                hasExistingEntries: entries.length > 0,
              }}
              variant="primary"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rate history</CardTitle>
        </CardHeader>
        <CardContent>
          {reversedEntries.length === 0 ? (
            <AppEmptyState
              icon={<Icons.Clock />}
              title="No rate history"
              description="Add a rate to control how time is billed across date ranges."
            />
          ) : (
            <div {...stylex.props(styles.historyList)}>
              {reversedEntries.map((entry) => {
                const status = resolveEntryStatus(entry, activeEntry, today);

                return (
                  <div
                    key={entry.effectiveFrom ?? "always"}
                    {...stylex.props(styles.historyRow)}
                  >
                    <div {...stylex.props(styles.historyRowInfo)}>
                      <div {...stylex.props(styles.historyRowMeta)}>
                        {entry.amount === null ? (
                          <span
                            {...stylex.props(styles.historyAmountInherited)}
                          >
                            {isWorkspaceTarget
                              ? "No default rate"
                              : "Inherited rate"}
                          </span>
                        ) : (
                          <span {...stylex.props(styles.historyAmount)}>
                            {moneyFormat.formatHourlyRate(entry.amount)}
                          </span>
                        )}
                        <span {...stylex.props(styles.historyDate)}>
                          {entry.effectiveFrom === null
                            ? "From the beginning"
                            : `From ${formatDay(entry.effectiveFrom)}`}
                        </span>
                      </div>
                    </div>
                    <div {...stylex.props(styles.historyRowEnd)}>
                      <Badge
                        variant={status === "Current" ? "primary" : "secondary"}
                      >
                        {status}
                      </Badge>
                      <ActionMenu
                        label={`Actions for ${entry.effectiveFrom === null ? "starting" : formatDay(entry.effectiveFrom)} rate`}
                        actions={hourlyRateActions}
                        subject={entry}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
