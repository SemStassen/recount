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
import {
  Collapsible,
  CollapsibleIndicator,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@recount/ui/collapsible";
import { focusStyles } from "@recount/ui/mixins.stylex";
import { StatusDot } from "@recount/ui/status-dot";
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
import { Link } from "@tanstack/react-router";
import { DateTime, Equal, Option } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { ActionMenu } from "#action/action-menu.tsx";
import { useActionRunner } from "#action/action-runner.tsx";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AppPageContent } from "#components/app-page.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { formatDay } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import {
  createHourlyRateAction,
  hourlyRateActions,
  updateHourlyRateAction,
} from "./hourly-rate-actions.ts";

const styles = stylex.create({
  section: {
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  hero: {
    gap: $spacing[4],
    alignItems: "flex-start",
    display: "flex",
    justifyContent: "space-between",
  },
  heroContent: {
    gap: $spacing[1.5],
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  eyebrow: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
  activeRateValue: {
    margin: 0,
    fontSize: $fontSize["2xl"],
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.semibold,
    letterSpacing: "-0.025em",
    lineHeight: 1.15,
  },
  activeRateEmpty: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.xl,
    fontWeight: $fontWeight.medium,
    lineHeight: 1.2,
  },
  subtitle: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  clientLink: {
    borderRadius: $radius.sm,
    color: $color.foreground,
    fontWeight: $fontWeight.medium,
    textDecorationColor: {
      default: $color.borderStrong,
      ":hover": $color.foreground,
    },
    textDecorationLine: "underline",
    textUnderlineOffset: "3px",
    transitionDuration: $duration.fast,
    transitionProperty: "text-decoration-color",
    transitionTimingFunction: $easing.standard,
  },
  upcomingButton: {
    borderRadius: $radius.sm,
    borderStyle: "none",
    gap: $spacing[2],
    paddingBlock: $spacing[0.5],
    paddingInline: 0,
    alignItems: "center",
    backgroundColor: "transparent",
    color: $color.foreground,
    cursor: "pointer",
    display: "inline-flex",
    fontFamily: "inherit",
    fontSize: $fontSize.sm,
    textAlign: "start",
    marginTop: $spacing[1],
    width: "fit-content",
  },
  upcomingStatic: {
    margin: 0,
    gap: $spacing[2],
    alignItems: "center",
    color: $color.foreground,
    display: "inline-flex",
    fontSize: $fontSize.sm,
    marginTop: $spacing[1],
  },
  upcomingText: {
    textDecorationLine: {
      default: "none",
      ":hover": "underline",
    },
    textUnderlineOffset: "3px",
  },
  upcomingAmount: {
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.medium,
  },
  disclosure: {
    marginTop: $spacing[2],
  },
  disclosureTrigger: {
    gap: $spacing[1.5],
    paddingBlock: $spacing[1],
    paddingInline: 0,
    color: {
      default: $color.mutedForeground,
      ":hover": $color.foreground,
    },
    fontSize: $fontSize.sm,
    justifyContent: "flex-start",
    transitionDuration: $duration.fast,
    transitionProperty: "color",
    transitionTimingFunction: $easing.standard,
    width: "fit-content",
  },
  disclosureContent: {
    gap: $spacing[1],
    display: "flex",
    flexDirection: "column",
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: 1,
    marginTop: $spacing[2.5],
    paddingTop: $spacing[2.5],
  },
  row: {
    borderRadius: $radius.md,
    gap: $spacing[2],
    marginInline: `calc(${$spacing[2]} * -1)`,
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": $color.muted,
    },
    display: "flex",
    paddingInlineEnd: $spacing[1],
    transitionDuration: $duration.fast,
    transitionProperty: "background-color",
    transitionTimingFunction: $easing.standard,
  },
  rowPast: {
    color: $color.mutedForeground,
  },
  rowMainButton: {
    borderRadius: $radius.md,
    borderStyle: "none",
    flex: "1",
    gap: $spacing[3],
    paddingBlock: $spacing[2],
    paddingInline: $spacing[2],
    alignItems: "center",
    backgroundColor: "transparent",
    color: "inherit",
    cursor: "pointer",
    display: "grid",
    fontFamily: "inherit",
    fontSize: $fontSize.sm,
    gridTemplateColumns: "minmax(7.5rem, auto) minmax(0, 1fr) auto",
    textAlign: "start",
    minWidth: 0,
  },
  rowMainStatic: {
    flex: "1",
    gap: $spacing[3],
    paddingBlock: $spacing[2],
    paddingInline: $spacing[2],
    alignItems: "center",
    display: "grid",
    fontSize: $fontSize.sm,
    gridTemplateColumns: "minmax(7.5rem, auto) minmax(0, 1fr) auto",
    minWidth: 0,
  },
  rateCell: {
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.medium,
    whiteSpace: "nowrap",
  },
  rateCellCurrent: {
    fontWeight: $fontWeight.semibold,
  },
  rateCellMuted: {
    color: $color.mutedForeground,
    fontWeight: $fontWeight.regular,
  },
  effectiveCell: {
    overflow: "hidden",
    fontVariantNumeric: "tabular-nums",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    minWidth: 0,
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
  fallbackRow: {
    gap: $spacing[3],
    alignItems: "center",
    color: $color.mutedForeground,
    display: "flex",
    fontSize: $fontSize.xs,
    justifyContent: "space-between",
    borderTopColor: $color.border,
    borderTopStyle: "dashed",
    borderTopWidth: 1,
    marginTop: $spacing[2],
    paddingTop: $spacing[2.5],
  },
  fallbackValue: {
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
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

  return entry.effectiveFrom === null
    ? `Until ${formatDay(endDay)}`
    : `${startLabel} – ${formatDay(endDay)}`;
}

interface ScheduleDisplayRow {
  readonly entry: HourlyRate;
  readonly nextEntry: HourlyRate | undefined;
  readonly status: EffectiveEntryStatus;
}

interface FallbackClient {
  readonly id: ClientId;
  readonly name: string;
  readonly activeAmount: HourlyRateAmount | null;
}

interface RateSubtitleProps {
  readonly isClientTarget: boolean;
  readonly isOwnActiveSource: boolean;
  readonly currentOwnEntry: HourlyRate | undefined;
  readonly fallbackClient: FallbackClient | null;
  readonly hasActiveRate: boolean;
}

function RateSubtitle({
  isClientTarget,
  isOwnActiveSource,
  currentOwnEntry,
  fallbackClient,
  hasActiveRate,
}: RateSubtitleProps) {
  if (isOwnActiveSource && currentOwnEntry !== undefined) {
    if (currentOwnEntry.effectiveFrom !== null) {
      return (
        <p {...stylex.props(styles.subtitle)}>
          Active since {formatDay(currentOwnEntry.effectiveFrom)}
        </p>
      );
    }

    return (
      <p {...stylex.props(styles.subtitle)}>
        {isClientTarget
          ? "Applies to projects without their own rate"
          : "Applies from the beginning"}
      </p>
    );
  }

  if (hasActiveRate && fallbackClient !== null) {
    return (
      <p {...stylex.props(styles.subtitle)}>
        Inherited from{" "}
        <Link
          from="/$workspaceSlug"
          to="/$workspaceSlug/clients/$clientId/rates"
          params={{ clientId: fallbackClient.id }}
          {...stylex.props(styles.clientLink, focusStyles.ring)}
        >
          {fallbackClient.name}
        </Link>
      </p>
    );
  }

  if (isClientTarget) {
    return (
      <p {...stylex.props(styles.subtitle)}>
        Applies to projects under this client that don&apos;t set their own
        rate.
      </p>
    );
  }

  if (fallbackClient !== null) {
    return (
      <p {...stylex.props(styles.subtitle)}>
        No rate set on this project or{" "}
        <Link
          from="/$workspaceSlug"
          to="/$workspaceSlug/clients/$clientId/rates"
          params={{ clientId: fallbackClient.id }}
          {...stylex.props(styles.clientLink, focusStyles.ring)}
        >
          {fallbackClient.name}
        </Link>
        .
      </p>
    );
  }

  return (
    <p {...stylex.props(styles.subtitle)}>
      Set a rate to bill tracked time on this project.
    </p>
  );
}

interface UpcomingChangeLineProps {
  readonly nextChange: HourlyRate;
  readonly fallbackClient: FallbackClient | null;
  readonly moneyFormat: ReturnType<typeof makeMoneyFormat>;
}

function UpcomingChangeLine({
  nextChange,
  fallbackClient,
  moneyFormat,
}: UpcomingChangeLineProps) {
  const actionRunner = useActionRunner();

  if (nextChange.effectiveFrom === null) {
    return null;
  }

  const canEdit = actionRunner.isAvailable(updateHourlyRateAction, nextChange);
  const formattedDay = formatDay(nextChange.effectiveFrom);

  const label = (() => {
    if (nextChange.amount !== null) {
      return (
        <>
          Changes to{" "}
          <span {...stylex.props(styles.upcomingAmount)}>
            {moneyFormat.formatHourlyRate(nextChange.amount)}
          </span>{" "}
          on {formattedDay}
        </>
      );
    }

    if (fallbackClient !== null) {
      return (
        <>
          Reverts to{" "}
          <span {...stylex.props(styles.upcomingAmount)}>
            {fallbackClient.name}
          </span>{" "}
          on {formattedDay}
        </>
      );
    }

    return <>Clears on {formattedDay}</>;
  })();

  if (!canEdit) {
    return (
      <p {...stylex.props(styles.upcomingStatic)}>
        <StatusDot state="warning" />
        <span>{label}</span>
      </p>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        actionRunner.run(updateHourlyRateAction, nextChange);
      }}
      {...stylex.props(styles.upcomingButton, focusStyles.ring)}
    >
      <StatusDot state="warning" />
      <span {...stylex.props(styles.upcomingText)}>{label}</span>
    </button>
  );
}

interface RateHistoryRowProps {
  readonly row: ScheduleDisplayRow;
  readonly clearedLabel: string;
  readonly moneyFormat: ReturnType<typeof makeMoneyFormat>;
}

function RateHistoryRow({
  row,
  clearedLabel,
  moneyFormat,
}: RateHistoryRowProps) {
  const actionRunner = useActionRunner();
  const { entry, nextEntry, status } = row;
  const canEdit = actionRunner.isAvailable(updateHourlyRateAction, entry);

  const content = (
    <>
      <span
        {...stylex.props(
          styles.rateCell,
          status === "current" && styles.rateCellCurrent,
          entry.amount === null && styles.rateCellMuted
        )}
      >
        {entry.amount === null
          ? clearedLabel
          : moneyFormat.formatHourlyRate(entry.amount)}
      </span>
      <span {...stylex.props(styles.effectiveCell)}>
        {formatEffectiveSpan(entry, nextEntry)}
      </span>
      <span
        {...stylex.props(
          styles.statusCell,
          status === "current" && styles.statusCellCurrent
        )}
      >
        {status === "current" && <StatusDot state="success" />}
        {status === "upcoming" && <StatusDot state="warning" />}
        {statusLabels[status]}
      </span>
    </>
  );

  return (
    <div {...stylex.props(styles.row, status === "past" && styles.rowPast)}>
      {canEdit ? (
        <button
          type="button"
          onClick={() => {
            actionRunner.run(updateHourlyRateAction, entry);
          }}
          {...stylex.props(styles.rowMainButton, focusStyles.ring)}
        >
          {content}
        </button>
      ) : (
        <div {...stylex.props(styles.rowMainStatic)}>{content}</div>
      )}
      <ActionMenu
        label={`Actions for ${entry.effectiveFrom === null ? "starting" : formatDay(entry.effectiveFrom)} rate`}
        actions={hourlyRateActions}
        subject={entry}
      />
    </div>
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
  const isClientTarget = HourlyRateTarget.isAnyOf(["Client"])(target);

  const context = hourlyRateContextForTarget(target, {
    clientIdOfProject: () => clientId,
  });

  const resolved = resolveEffectiveHourlyRateAt(hourlyRates, context, today);
  const activeRate = resolved?.amount ?? null;

  const isOwnActiveSource =
    resolved !== null && Equal.equals(resolved.source, target);

  const nextChange = nextHourlyRateChange(hourlyRates, target, today);
  const entries = hourlyRatesForTarget(hourlyRates, target);
  const statusOf = makeHourlyRateStatusClassifier(entries, today);

  const displayRows: ReadonlyArray<ScheduleDisplayRow> = entries
    .map((entry, index) => ({
      entry,
      nextEntry: entries[index + 1],
      status: statusOf(entry),
    }))
    .toReversed();

  const currentOwnEntry = displayRows.find(
    ({ status }) => status === "current"
  )?.entry;

  const fallbackClient: FallbackClient | null = (() => {
    if (isClientTarget || clientId === null) {
      return null;
    }

    const client = clients.find(({ id }) => id === clientId);

    if (client === undefined) {
      return null;
    }

    const clientTarget = HourlyRateTarget.cases.Client.make({ clientId });

    const clientResolved = resolveEffectiveHourlyRateAt(
      hourlyRates,
      hourlyRateContextForTarget(clientTarget, {
        clientIdOfProject: () => null,
      }),
      today
    );

    return {
      id: client.id,
      name: client.name,
      activeAmount: clientResolved?.amount ?? null,
    };
  })();

  const clearedLabel =
    fallbackClient === null
      ? "No rate"
      : `Inherited from ${fallbackClient.name}`;

  const disclosureLabel =
    fallbackClient === null
      ? `Rate history (${entries.length})`
      : `History & fallback (${entries.length})`;

  return (
    <AppPageContent width="narrow">
      <section {...stylex.props(styles.section)}>
        <div {...stylex.props(styles.hero)}>
          <div {...stylex.props(styles.heroContent)}>
            <p {...stylex.props(styles.eyebrow)}>
              {isClientTarget ? "Client rate" : "Project rate"}
            </p>
            {activeRate === null ? (
              <p {...stylex.props(styles.activeRateEmpty)}>No rate set</p>
            ) : (
              <p {...stylex.props(styles.activeRateValue)}>
                {moneyFormat.formatHourlyRate(activeRate)}
              </p>
            )}
            <RateSubtitle
              isClientTarget={isClientTarget}
              isOwnActiveSource={isOwnActiveSource}
              currentOwnEntry={currentOwnEntry}
              fallbackClient={fallbackClient}
              hasActiveRate={activeRate !== null}
            />
            {nextChange !== null && (
              <UpcomingChangeLine
                nextChange={nextChange}
                fallbackClient={fallbackClient}
                moneyFormat={moneyFormat}
              />
            )}
          </div>
          <ActionButton
            action={createHourlyRateAction}
            subject={{ target, hasExistingEntries: entries.length > 0 }}
            variant="secondary"
            size="sm"
          />
        </div>

        {entries.length > 0 && (
          <Collapsible defaultOpen={false} xstyle={styles.disclosure}>
            <CollapsibleTrigger xstyle={styles.disclosureTrigger}>
              <CollapsibleIndicator />
              <span>{disclosureLabel}</span>
            </CollapsibleTrigger>
            <CollapsiblePanel>
              <div {...stylex.props(styles.disclosureContent)}>
                {displayRows.map((row) => (
                  <RateHistoryRow
                    key={row.entry.effectiveFrom ?? "always"}
                    row={row}
                    clearedLabel={clearedLabel}
                    moneyFormat={moneyFormat}
                  />
                ))}
                {fallbackClient !== null && (
                  <div {...stylex.props(styles.fallbackRow)}>
                    <span>Fallback when unset</span>
                    <span {...stylex.props(styles.fallbackValue)}>
                      <Link
                        from="/$workspaceSlug"
                        to="/$workspaceSlug/clients/$clientId/rates"
                        params={{ clientId: fallbackClient.id }}
                        {...stylex.props(styles.clientLink, focusStyles.ring)}
                      >
                        {fallbackClient.name}
                      </Link>{" "}
                      ·{" "}
                      {fallbackClient.activeAmount === null
                        ? "No rate"
                        : moneyFormat.formatHourlyRate(
                            fallbackClient.activeAmount
                          )}
                    </span>
                  </div>
                )}
              </div>
            </CollapsiblePanel>
          </Collapsible>
        )}
      </section>
    </AppPageContent>
  );
}
