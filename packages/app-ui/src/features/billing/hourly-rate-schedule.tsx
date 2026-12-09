import { useAtomValue } from "@effect/atom-react";
import type { HourlyRate, HourlyRateAmount } from "@recount/domain/billing";
import {
  hourlyRateContextForTarget,
  hourlyRatesForTarget,
  HourlyRateTarget,
  makeHourlyRateStatusClassifier,
  nextHourlyRateChange,
  resolveEffectiveHourlyRateAt,
} from "@recount/domain/billing";
import { CalendarDate, calendarDateInZone } from "@recount/kernel";
import type { ClientId, EffectiveEntryStatus } from "@recount/kernel";
import { Badge } from "@recount/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@recount/ui/card";
import { Icons } from "@recount/ui/icons";
import {
  $color,
  $duration,
  $easing,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Equal, Option } from "effect";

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
    gap: $spacing[1],
    display: "flex",
    flexDirection: "column",
  },
  summaryEyebrow: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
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
    marginTop: $spacing[1.5],
  },
  historyList: {
    display: "flex",
    flexDirection: "column",
  },
  historyRow: {
    borderRadius: $radius.md,
    gap: $spacing[3],
    marginInline: `calc(${$spacing[2]} * -1)`,
    paddingBlock: $spacing[2.5],
    paddingInline: $spacing[2],
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": $color.muted,
    },
    display: "flex",
    justifyContent: "space-between",
    transitionDuration: $duration.fast,
    transitionProperty: "background-color",
    transitionTimingFunction: $easing.standard,
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: {
      default: 1,
      ":first-child": 0,
    },
  },
  historyRowInfo: {
    gap: $spacing[3],
    alignItems: "center",
    display: "flex",
    minWidth: 0,
  },
  timelineDot: {
    borderRadius: $radius.full,
    flexShrink: 0,
    height: $spacing[2],
    width: $spacing[2],
  },
  timelineDotCurrent: {
    backgroundColor: $color.primary,
  },
  timelineDotUpcoming: {
    borderColor: $color.primary,
    borderStyle: "solid",
    borderWidth: 1.5,
    backgroundColor: "transparent",
  },
  timelineDotPast: {
    backgroundColor: $color.borderStrong,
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
    fontVariantNumeric: "tabular-nums",
  },
  historyRowEnd: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
  },
});

const statusLabels: Record<EffectiveEntryStatus, string> = {
  upcoming: "Upcoming",
  current: "Current",
  past: "Past",
};

const timelineDotStyles: Record<
  EffectiveEntryStatus,
  | typeof styles.timelineDotCurrent
  | typeof styles.timelineDotUpcoming
  | typeof styles.timelineDotPast
> = {
  current: styles.timelineDotCurrent,
  upcoming: styles.timelineDotUpcoming,
  past: styles.timelineDotPast,
};

function previousCalendarDay(day: CalendarDate): CalendarDate {
  return CalendarDate.make(
    DateTime.formatIsoDateUtc(
      DateTime.subtract(DateTime.makeUnsafe(`${day}T00:00:00Z`), { days: 1 })
    )
  );
}

function formatEffectiveSpan(
  entry: HourlyRate,
  nextEntry: HourlyRate | undefined
): string {
  const startLabel =
    entry.effectiveFrom === null
      ? "From the beginning"
      : formatDay(entry.effectiveFrom);

  if (nextEntry?.effectiveFrom == null) {
    return entry.effectiveFrom === null
      ? startLabel
      : `From ${formatDay(entry.effectiveFrom)}`;
  }

  const endDay = previousCalendarDay(nextEntry.effectiveFrom);

  if (entry.effectiveFrom !== null && entry.effectiveFrom === endDay) {
    return formatDay(entry.effectiveFrom);
  }

  return `${startLabel} – ${formatDay(endDay)}`;
}

function formatSourceLabel(
  resolved: {
    readonly source: HourlyRateTarget;
    readonly amount: HourlyRateAmount;
  } | null,
  target: HourlyRateTarget,
  clients: ReadonlyArray<{ readonly id: ClientId; readonly name: string }>
): string {
  if (resolved === null) {
    return HourlyRateTarget.isAnyOf(["Workspace"])(target)
      ? "No default rate set"
      : "No rate set";
  }

  const isOwn = Equal.equals(resolved.source, target);

  return HourlyRateTarget.match(resolved.source, {
    Workspace: () =>
      isOwn ? "Workspace default rate" : "Inherited from workspace default",
    Client: ({ clientId }) =>
      isOwn
        ? "Set on this client"
        : `Inherited from ${clients.find((client) => client.id === clientId)?.name ?? "client"}`,
    Project: () => "Set on this project",
  });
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
  const isWorkspaceTarget = HourlyRateTarget.isAnyOf(["Workspace"])(target);

  const context = hourlyRateContextForTarget(target, {
    clientIdOfProject: () => clientId,
  });

  const resolved = resolveEffectiveHourlyRateAt(hourlyRates, context, today);
  const activeRate = resolved?.amount ?? null;
  const sourceLabel = formatSourceLabel(resolved, target, clients);

  const nextChange = nextHourlyRateChange(hourlyRates, target, today);
  const entries = hourlyRatesForTarget(hourlyRates, target);
  const statusOf = makeHourlyRateStatusClassifier(entries, today);

  const displayRows = entries
    .map((entry, index) => ({
      entry,
      nextEntry: entries[index + 1],
      status: statusOf(entry),
    }))
    .toReversed();

  return (
    <div {...stylex.props(styles.root)}>
      <Card>
        <CardContent>
          <div {...stylex.props(styles.summaryHeader)}>
            <div {...stylex.props(styles.summaryMain)}>
              <span {...stylex.props(styles.summaryEyebrow)}>
                {isWorkspaceTarget
                  ? "Current default rate"
                  : "Current hourly rate"}
              </span>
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
          {displayRows.length === 0 ? (
            <AppEmptyState
              icon={<Icons.Clock />}
              title="No rate history"
              description="Add a rate to control how time is billed across date ranges."
            />
          ) : (
            <div {...stylex.props(styles.historyList)}>
              {displayRows.map(({ entry, nextEntry, status }) => (
                <div
                  key={entry.effectiveFrom ?? "always"}
                  {...stylex.props(styles.historyRow)}
                >
                  <div {...stylex.props(styles.historyRowInfo)}>
                    <span
                      aria-hidden={true}
                      {...stylex.props(
                        styles.timelineDot,
                        timelineDotStyles[status]
                      )}
                    />
                    <div {...stylex.props(styles.historyRowMeta)}>
                      {entry.amount === null ? (
                        <span {...stylex.props(styles.historyAmountInherited)}>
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
                        {formatEffectiveSpan(entry, nextEntry)}
                      </span>
                    </div>
                  </div>
                  <div {...stylex.props(styles.historyRowEnd)}>
                    <Badge
                      variant={status === "current" ? "primary" : "secondary"}
                    >
                      {statusLabels[status]}
                    </Badge>
                    <ActionMenu
                      label={`Actions for ${entry.effectiveFrom === null ? "starting" : formatDay(entry.effectiveFrom)} rate`}
                      actions={hourlyRateActions}
                      subject={entry}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
