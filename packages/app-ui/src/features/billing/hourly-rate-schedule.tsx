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
import { Card, CardContent, CardHeader, CardTitle } from "@recount/ui/card";
import { StatusDot } from "@recount/ui/status-dot";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@recount/ui/table";
import {
  $breakpoint,
  $color,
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
import { AppPageContent } from "#components/app-page.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { formatDay } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import {
  createHourlyRateAction,
  hourlyRateActions,
} from "./hourly-rate-actions.ts";

const styles = stylex.create({
  body: {
    flex: "1",
    overflow: {
      default: "hidden",
      [$breakpoint.mobile]: "auto",
    },
    display: "flex",
    flexDirection: {
      default: "row",
      [$breakpoint.mobile]: "column",
    },
    minHeight: 0,
  },
  scheduleSection: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  scheduleTitle: {
    margin: 0,
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
  sidePanel: {
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    paddingBlockEnd: $spacing[4],
    paddingInlineEnd: $spacing[4],
    paddingInlineStart: {
      default: $spacing[2],
      [$breakpoint.mobile]: $spacing[4],
    },
    overflowY: {
      default: "auto",
      [$breakpoint.mobile]: "visible",
    },
    width: {
      default: 320,
      [$breakpoint.mobile]: "100%",
    },
  },
  rateCell: {
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.medium,
    whiteSpace: "nowrap",
  },
  rateCellMuted: {
    color: $color.mutedForeground,
    fontWeight: $fontWeight.regular,
  },
  effectiveCell: {
    color: $color.mutedForeground,
    fontVariantNumeric: "tabular-nums",
  },
  statusCell: {
    gap: $spacing[1.5],
    alignItems: "center",
    color: $color.mutedForeground,
    display: "inline-flex",
    fontSize: $fontSize.xs,
    whiteSpace: "nowrap",
  },
  statusCellCurrent: {
    color: $color.foreground,
    fontWeight: $fontWeight.medium,
  },
  actionsHead: {
    textAlign: "end",
    width: $spacing[12],
  },
  actionsCell: {
    display: "flex",
    justifyContent: "flex-end",
  },
  activeRateValue: {
    margin: 0,
    fontSize: $fontSize.xl,
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.semibold,
    lineHeight: 1.2,
  },
  activeRateEmpty: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
  activeRateNote: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    lineHeight: 1.5,
  },
  chainList: {
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    listStyleType: "none",
  },
  chainRow: {
    gap: $spacing[3],
    paddingBlock: $spacing[2],
    alignItems: "center",
    display: "flex",
    fontSize: $fontSize.sm,
    justifyContent: "space-between",
    paddingBlockEnd: {
      default: $spacing[2],
      ":last-child": 0,
    },
    paddingBlockStart: {
      default: $spacing[2],
      ":first-child": 0,
    },
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: {
      default: 1,
      ":first-child": 0,
    },
  },
  chainLabel: {
    gap: $spacing[1.5],
    alignItems: "center",
    color: $color.mutedForeground,
    display: "inline-flex",
    minWidth: 0,
  },
  chainLabelActive: {
    color: $color.foreground,
    fontWeight: $fontWeight.medium,
  },
  chainName: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  chainValue: {
    color: $color.mutedForeground,
    flexShrink: 0,
    fontVariantNumeric: "tabular-nums",
  },
  chainValueActive: {
    color: $color.foreground,
    fontWeight: $fontWeight.medium,
  },
  nextChangeBox: {
    margin: 0,
    padding: $spacing[2.5],
    borderRadius: $radius.md,
    backgroundColor: $color.muted,
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    lineHeight: 1.5,
  },
  nextChangeEmphasis: {
    color: $color.foreground,
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.medium,
  },
});

const statusLabels: Record<EffectiveEntryStatus, string> = {
  upcoming: "Upcoming",
  current: "Current",
  past: "Past",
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

interface ResolutionLevel {
  readonly key: string;
  readonly label: string;
  readonly amount: HourlyRateAmount | null;
  readonly isActiveSource: boolean;
}

function buildProjectResolutionLevels({
  target,
  clientId,
  hourlyRates,
  clients,
  today,
  activeSource,
}: {
  readonly target: HourlyRateTarget;
  readonly clientId: ClientId | null;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly clients: ReadonlyArray<{
    readonly id: ClientId;
    readonly name: string;
  }>;
  readonly today: CalendarDate;
  readonly activeSource: HourlyRateTarget | null;
}): ReadonlyArray<ResolutionLevel> {
  const ownAmount = (
    levelTarget: HourlyRateTarget
  ): HourlyRateAmount | null => {
    const context = hourlyRateContextForTarget(levelTarget, {
      clientIdOfProject: () => clientId,
    });

    const resolved = resolveEffectiveHourlyRateAt(hourlyRates, context, today);

    return resolved !== null && Equal.equals(resolved.source, levelTarget)
      ? resolved.amount
      : null;
  };

  const clientTarget =
    clientId === null ? null : HourlyRateTarget.cases.Client.make({ clientId });

  const clientName =
    clientId === null
      ? null
      : (clients.find((client) => client.id === clientId)?.name ?? null);

  return [
    {
      key: "project",
      label: "Project",
      amount: ownAmount(target),
      isActiveSource:
        activeSource !== null && Equal.equals(activeSource, target),
    },
    {
      key: "client",
      label: clientName === null ? "Client" : `Client · ${clientName}`,
      amount: clientTarget === null ? null : ownAmount(clientTarget),
      isActiveSource:
        clientTarget !== null &&
        activeSource !== null &&
        Equal.equals(activeSource, clientTarget),
    },
  ];
}

interface ScheduleDisplayRow {
  readonly entry: HourlyRate;
  readonly nextEntry: HourlyRate | undefined;
  readonly status: EffectiveEntryStatus;
}

function emptyScheduleDescription(
  isClientTarget: boolean,
  hasClient: boolean
): string {
  if (isClientTarget) {
    return "Add a rate to apply across this client's projects that don't set their own.";
  }

  if (hasClient) {
    return "This project inherits its client's rate until you add a rate here.";
  }

  return "Add a rate to bill tracked time on this project.";
}

interface RateScheduleTableProps {
  readonly displayRows: ReadonlyArray<ScheduleDisplayRow>;
  readonly target: HourlyRateTarget;
  readonly hasClient: boolean;
  readonly moneyFormat: ReturnType<typeof makeMoneyFormat>;
}

function RateScheduleTable({
  displayRows,
  target,
  hasClient,
  moneyFormat,
}: RateScheduleTableProps) {
  const isClientTarget = HourlyRateTarget.isAnyOf(["Client"])(target);

  if (displayRows.length === 0) {
    return (
      <AppEmptyState
        title="No rates scheduled"
        description={emptyScheduleDescription(isClientTarget, hasClient)}
      />
    );
  }

  const clearedLabel =
    !isClientTarget && hasClient ? "Inherited from client" : "No rate";

  return (
    <Table aria-label="Rate schedule">
      <TableHeader>
        <TableRow>
          <TableHead>Rate</TableHead>
          <TableHead>Effective</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>
            <span {...stylex.props(styles.actionsHead)}>Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {displayRows.map(({ entry, nextEntry, status }) => (
          <TableRow key={entry.effectiveFrom ?? "always"}>
            <TableCell>
              <span
                {...stylex.props(
                  styles.rateCell,
                  entry.amount === null && styles.rateCellMuted
                )}
              >
                {entry.amount === null
                  ? clearedLabel
                  : moneyFormat.formatHourlyRate(entry.amount)}
              </span>
            </TableCell>
            <TableCell>
              <span {...stylex.props(styles.effectiveCell)}>
                {formatEffectiveSpan(entry, nextEntry)}
              </span>
            </TableCell>
            <TableCell>
              <span
                {...stylex.props(
                  styles.statusCell,
                  status === "current" && styles.statusCellCurrent
                )}
              >
                {status === "current" && <StatusDot state="success" />}
                {statusLabels[status]}
              </span>
            </TableCell>
            <TableCell>
              <div {...stylex.props(styles.actionsCell)}>
                <ActionMenu
                  label={`Actions for ${entry.effectiveFrom === null ? "starting" : formatDay(entry.effectiveFrom)} rate`}
                  actions={hourlyRateActions}
                  subject={entry}
                />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

interface ActiveRateResolutionCardProps {
  readonly target: HourlyRateTarget;
  readonly hasClient: boolean;
  readonly activeRate: HourlyRateAmount | null;
  readonly resolutionLevels: ReadonlyArray<ResolutionLevel>;
  readonly nextChange: HourlyRate | null;
  readonly moneyFormat: ReturnType<typeof makeMoneyFormat>;
}

function ActiveRateResolutionCard({
  target,
  hasClient,
  activeRate,
  resolutionLevels,
  nextChange,
  moneyFormat,
}: ActiveRateResolutionCardProps) {
  const isClientTarget = HourlyRateTarget.isAnyOf(["Client"])(target);

  const clearedNextChangePrefix =
    !isClientTarget && hasClient
      ? "Reverts to client rate starting "
      : "Rate clears starting ";

  return (
    <Card render={<section />}>
      <CardHeader>
        <CardTitle>Active today</CardTitle>
      </CardHeader>
      <CardContent>
        {activeRate === null ? (
          <p {...stylex.props(styles.activeRateEmpty)}>No rate set</p>
        ) : (
          <p {...stylex.props(styles.activeRateValue)}>
            {moneyFormat.formatHourlyRate(activeRate)}
          </p>
        )}

        {isClientTarget ? (
          <p {...stylex.props(styles.activeRateNote)}>
            Applies to projects under this client that don&apos;t set their own
            rate.
          </p>
        ) : (
          <ul {...stylex.props(styles.chainList)}>
            {resolutionLevels.map((level) => (
              <li key={level.key} {...stylex.props(styles.chainRow)}>
                <span
                  {...stylex.props(
                    styles.chainLabel,
                    level.isActiveSource && styles.chainLabelActive
                  )}
                >
                  {level.isActiveSource && <StatusDot state="success" />}
                  <span {...stylex.props(styles.chainName)}>{level.label}</span>
                </span>
                <span
                  {...stylex.props(
                    styles.chainValue,
                    level.isActiveSource && styles.chainValueActive
                  )}
                >
                  {level.amount === null
                    ? "—"
                    : moneyFormat.formatHourlyRate(level.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}

        {nextChange !== null && nextChange.effectiveFrom !== null && (
          <p {...stylex.props(styles.nextChangeBox)}>
            {nextChange.amount === null ? (
              <>
                {clearedNextChangePrefix}
                <span {...stylex.props(styles.nextChangeEmphasis)}>
                  {formatDay(nextChange.effectiveFrom)}
                </span>
                .
              </>
            ) : (
              <>
                Next scheduled rate:{" "}
                <span {...stylex.props(styles.nextChangeEmphasis)}>
                  {moneyFormat.formatHourlyRate(nextChange.amount)}
                </span>{" "}
                starting {formatDay(nextChange.effectiveFrom)}.
              </>
            )}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export interface CreateHourlyRateButtonProps {
  readonly target: HourlyRateTarget;
}

export function CreateHourlyRateButton({
  target,
}: CreateHourlyRateButtonProps) {
  const viewableBilling = useWorkspaceQuerySuspense(getViewableBillingQuery);

  if (Option.isNone(viewableBilling)) {
    return null;
  }

  const hasExistingEntries =
    hourlyRatesForTarget(viewableBilling.value.hourlyRates, target).length > 0;

  return (
    <ActionButton
      action={createHourlyRateAction}
      subject={{ target, hasExistingEntries }}
      variant="secondary"
      size="sm"
    />
  );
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

  const context = hourlyRateContextForTarget(target, {
    clientIdOfProject: () => clientId,
  });

  const resolved = resolveEffectiveHourlyRateAt(hourlyRates, context, today);
  const activeRate = resolved?.amount ?? null;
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

  const resolutionLevels = HourlyRateTarget.isAnyOf(["Project"])(target)
    ? buildProjectResolutionLevels({
        target,
        clientId,
        hourlyRates,
        clients,
        today,
        activeSource: resolved?.source ?? null,
      })
    : [];

  return (
    <div {...stylex.props(styles.body)}>
      <AppPageContent width="narrow" paddingTop="none">
        <section {...stylex.props(styles.scheduleSection)}>
          <h2 {...stylex.props(styles.scheduleTitle)}>Rate schedule</h2>
          <RateScheduleTable
            displayRows={displayRows}
            target={target}
            hasClient={clientId !== null}
            moneyFormat={moneyFormat}
          />
        </section>
      </AppPageContent>

      <aside {...stylex.props(styles.sidePanel)}>
        <ActiveRateResolutionCard
          target={target}
          hasClient={clientId !== null}
          activeRate={activeRate}
          resolutionLevels={resolutionLevels}
          nextChange={nextChange}
          moneyFormat={moneyFormat}
        />
      </aside>
    </div>
  );
}
