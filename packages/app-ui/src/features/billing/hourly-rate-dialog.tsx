import type { HourlyRate, HourlyRateAmount } from "@recount/domain/billing";
import {
  DeleteHourlyRateCommand,
  hourlyRateContextForTarget,
  hourlyRatesForTarget,
  HourlyRateTarget,
  overridingHourlyRateTargetsFrom,
  resolveEffectiveHourlyRateAt,
  resolveInheritedHourlyRateAt,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import { CalendarDate } from "@recount/kernel";
import type { ClientId, ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import {
  createDialogHandle,
  Dialog,
  DialogBody,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import { focusStyles } from "@recount/ui/mixins.stylex";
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
import { DateTime, Effect, Equal, Option, Schema } from "effect";
import { Suspense } from "react";

import { getBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { PendingIndicator } from "#components/pending-indicator.tsx";
import { useIsMounted } from "#hooks/use-is-mounted.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { HourlyRateInput } from "#lib/amount-input.ts";
import { formatDay } from "#lib/date-time-format.ts";
import { currentDate } from "#lib/date-time.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export type HourlyRateDialogPayload =
  | {
      readonly kind: "create";
      readonly target: HourlyRateTarget;
      readonly hasExistingEntries: boolean;
    }
  | {
      readonly kind: "update";
      readonly hourlyRate: HourlyRate;
    };

export const hourlyRateDialogHandle =
  createDialogHandle<HourlyRateDialogPayload>();

const decodeHourlyRateInput = Schema.decodeUnknownOption(HourlyRateInput);

function previousCalendarDay(day: CalendarDate): CalendarDate {
  return CalendarDate.make(
    DateTime.formatIsoDateUtc(
      DateTime.subtract(DateTime.makeUnsafe(`${day}T00:00:00Z`), { days: 1 })
    )
  );
}

function makeHourlyRateFormSchema({
  existingEffectiveFroms,
  editingEffectiveFrom,
}: {
  readonly existingEffectiveFroms: ReadonlyArray<CalendarDate | null>;
  readonly editingEffectiveFrom: CalendarDate | null | undefined;
}) {
  return Schema.Struct({
    fromBeginning: Schema.Boolean,
    effectiveFrom: CalendarDate,
    rateMode: Schema.Literals(["amount", "inherited"]),
    // Validated conditionally below so hidden invalid input does not block switching to inherited.
    amount: Schema.String,
  }).check(
    Schema.makeFilter(({ fromBeginning, effectiveFrom }) => {
      const nextEffectiveFrom = fromBeginning ? null : effectiveFrom;

      const isUnchanged =
        editingEffectiveFrom !== undefined &&
        Equal.equals(editingEffectiveFrom, nextEffectiveFrom);

      if (isUnchanged) {
        return true;
      }

      const isOccupied = existingEffectiveFroms.some((existing) =>
        Equal.equals(existing, nextEffectiveFrom)
      );

      if (!isOccupied) {
        return true;
      }

      return fromBeginning
        ? {
            path: ["fromBeginning"],
            issue: "A starting rate already exists. Edit it instead.",
          }
        : {
            path: ["effectiveFrom"],
            issue: "A rate already exists for this date.",
          };
    }),
    Schema.makeFilter(({ fromBeginning, rateMode, amount }) => {
      const isAmountRequired = fromBeginning || rateMode === "amount";

      if (!isAmountRequired) {
        return true;
      }

      const decoded = decodeHourlyRateInput(amount);

      if (Option.isNone(decoded)) {
        return {
          path: ["amount"],
          issue: "Enter an amount such as 85.50",
        };
      }

      if (decoded.value === null) {
        return {
          path: ["amount"],
          issue: "Enter an hourly rate",
        };
      }

      return true;
    })
  );
}

const styles = stylex.create({
  body: {
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
  },
  row: {
    gap: $spacing[3],
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
  },
  impact: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    lineHeight: 1.5,
  },
  impactEmphasis: {
    color: $color.foreground,
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.medium,
  },
  moreLinks: {
    gap: $spacing[4],
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    paddingTop: $spacing[0.5],
  },
  textLink: {
    padding: 0,
    borderRadius: $radius.sm,
    borderStyle: "none",
    backgroundColor: "transparent",
    color: {
      default: $color.mutedForeground,
      ":hover": $color.foreground,
    },
    cursor: "pointer",
    fontFamily: "inherit",
    fontSize: $fontSize.xs,
    transitionDuration: $duration.fast,
    transitionProperty: "color",
    transitionTimingFunction: $easing.standard,
  },
});

const errorMessages = {
  "client/ClientNotFoundError": "This client no longer exists.",
  "project/ProjectNotFoundError": "This project no longer exists.",
} as const;

function formatNameList(names: ReadonlyArray<string>): string {
  const shown = names.slice(0, 3);
  const remaining = names.length - shown.length;

  return remaining > 0
    ? `${shown.join(", ")}, and ${remaining} more`
    : shown.join(", ");
}

function buildOverrideNotice({
  target,
  effectiveDate,
  hourlyRates,
  projects,
}: {
  readonly target: HourlyRateTarget;
  readonly effectiveDate: CalendarDate | null;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly projects: ReadonlyArray<{
    readonly id: ProjectId;
    readonly clientId: ClientId | null;
    readonly name: string;
    readonly archivedAt: unknown;
  }>;
}): string | null {
  if (!HourlyRateTarget.isAnyOf(["Client"])(target)) {
    return null;
  }

  const activeProjectsById = new Map(
    projects
      .filter(
        (project) =>
          project.archivedAt === null && project.clientId === target.clientId
      )
      .map((project) => [project.id, project])
  );

  const overridingTargets = overridingHourlyRateTargetsFrom(
    hourlyRates,
    target,
    effectiveDate,
    (candidate) =>
      HourlyRateTarget.isAnyOf(["Project"])(candidate) &&
      activeProjectsById.has(candidate.projectId)
  );

  const overriddenProjectNames = overridingTargets.flatMap((overridingTarget) =>
    HourlyRateTarget.match(overridingTarget, {
      Client: () => [],
      Project: ({ projectId }) => {
        const project = activeProjectsById.get(projectId);

        return project === undefined ? [] : [project.name];
      },
    })
  );

  const count = overriddenProjectNames.length;

  if (count === 0) {
    return null;
  }

  const noun = count === 1 ? "project" : "projects";
  const verb = count === 1 ? "has" : "have";
  const possessive = count === 1 ? "its" : "their";

  return `${count} ${noun} ${verb} ${possessive} own rate for some or all of this period: ${formatNameList(overriddenProjectNames)}.`;
}

function getDialogCopy(
  payload: HourlyRateDialogPayload,
  target: HourlyRateTarget
) {
  if (payload.kind === "update") {
    return { title: "Edit rate", submitLabel: "Save rate" } as const;
  }

  const isClientTarget = HourlyRateTarget.isAnyOf(["Client"])(target);

  if (payload.hasExistingEntries) {
    return {
      title: isClientTarget ? "Change client rate" : "Change project rate",
      submitLabel: "Save rate",
    } as const;
  }

  return {
    title: isClientTarget ? "Set client rate" : "Set project rate",
    submitLabel: "Save rate",
  } as const;
}

interface ImpactSentenceProps {
  readonly fromBeginning: boolean;
  readonly rateMode: "amount" | "inherited";
  readonly amountText: string;
  readonly effectiveDate: CalendarDate | null;
  readonly target: HourlyRateTarget;
  readonly clientName: string | null;
  readonly inheritedRate: HourlyRateAmount | null;
  readonly priorRate: HourlyRateAmount | null;
  readonly nextDatedStart: CalendarDate | null;
  readonly moneyFormat: ReturnType<typeof makeMoneyFormat>;
}

function ImpactSentence({
  fromBeginning,
  rateMode,
  amountText,
  effectiveDate,
  target,
  clientName,
  inheritedRate,
  priorRate,
  nextDatedStart,
  moneyFormat,
}: ImpactSentenceProps) {
  const parsedAmount = Option.getOrNull(decodeHourlyRateInput(amountText));

  const formattedAmount =
    parsedAmount === null ? null : moneyFormat.formatHourlyRate(parsedAmount);

  const earlierSuffix =
    priorRate === null ? null : (
      <>
        {" "}
        Earlier time stays at{" "}
        <span {...stylex.props(styles.impactEmphasis)}>
          {moneyFormat.formatHourlyRate(priorRate)}
        </span>
        .
      </>
    );

  if (fromBeginning) {
    return (
      <p {...stylex.props(styles.impact)}>
        Applies{" "}
        {formattedAmount === null ? (
          "this rate"
        ) : (
          <span {...stylex.props(styles.impactEmphasis)}>
            {formattedAmount}
          </span>
        )}{" "}
        {nextDatedStart === null ? (
          "to all dates until a later rate change."
        ) : (
          <>
            from the beginning until{" "}
            <span {...stylex.props(styles.impactEmphasis)}>
              {formatDay(previousCalendarDay(nextDatedStart))}
            </span>
            .
          </>
        )}
      </p>
    );
  }

  if (effectiveDate === null) {
    return null;
  }

  const dayLabel = formatDay(effectiveDate);

  if (rateMode === "inherited") {
    if (HourlyRateTarget.isAnyOf(["Client"])(target)) {
      return (
        <p {...stylex.props(styles.impact)}>
          From <span {...stylex.props(styles.impactEmphasis)}>{dayLabel}</span>,
          this client has no rate unless a project sets its own.{earlierSuffix}
        </p>
      );
    }

    if (clientName !== null && inheritedRate !== null) {
      return (
        <p {...stylex.props(styles.impact)}>
          From <span {...stylex.props(styles.impactEmphasis)}>{dayLabel}</span>,
          this project uses{" "}
          <span {...stylex.props(styles.impactEmphasis)}>{clientName}</span> (
          <span {...stylex.props(styles.impactEmphasis)}>
            {moneyFormat.formatHourlyRate(inheritedRate)}
          </span>
          ).{earlierSuffix}
        </p>
      );
    }

    return (
      <p {...stylex.props(styles.impact)}>
        Time from{" "}
        <span {...stylex.props(styles.impactEmphasis)}>{dayLabel}</span> will
        have no hourly rate.{earlierSuffix}
      </p>
    );
  }

  return (
    <p {...stylex.props(styles.impact)}>
      Time from <span {...stylex.props(styles.impactEmphasis)}>{dayLabel}</span>{" "}
      bills at{" "}
      {formattedAmount === null ? (
        "this rate"
      ) : (
        <span {...stylex.props(styles.impactEmphasis)}>{formattedAmount}</span>
      )}
      .{earlierSuffix}
    </p>
  );
}

interface HourlyRateDialogFormProps {
  readonly payload: HourlyRateDialogPayload;
}

function HourlyRateDialogForm({ payload }: HourlyRateDialogFormProps) {
  const isMounted = useIsMounted();
  const workspace = useWorkspace();
  const { settings, hourlyRates } = useWorkspaceQuerySuspense(getBillingQuery);
  const clients = useWorkspaceQuerySuspense(listClientsQuery);
  const projects = useWorkspaceQuerySuspense(listProjectsQuery);

  const today = currentDate(workspace.timeZone);
  const moneyFormat = makeMoneyFormat(settings.currency);

  const target =
    payload.kind === "update" ? payload.hourlyRate.target : payload.target;

  const projectClientId = HourlyRateTarget.match(target, {
    Client: () => null,
    Project: ({ projectId }) =>
      projects.find((project) => project.id === projectId)?.clientId ?? null,
  });

  const projectClientName =
    projectClientId === null
      ? null
      : (clients.find((client) => client.id === projectClientId)?.name ??
        "client");

  const context = hourlyRateContextForTarget(target, {
    clientIdOfProject: () => projectClientId,
  });

  const targetEntries = hourlyRatesForTarget(hourlyRates, target);

  const existingEffectiveFroms = targetEntries.map(
    ({ effectiveFrom }) => effectiveFrom
  );

  const editingEffectiveFrom =
    payload.kind === "update" ? payload.hourlyRate.effectiveFrom : undefined;

  const hasOtherBaseRate = existingEffectiveFroms.some(
    (existing) => existing === null && editingEffectiveFrom !== null
  );

  const nextDatedStart =
    targetEntries.find(
      (entry) =>
        entry.effectiveFrom !== null &&
        !Equal.equals(entry.effectiveFrom, editingEffectiveFrom)
    )?.effectiveFrom ?? null;

  const activeToday = resolveEffectiveHourlyRateAt(hourlyRates, context, today);

  const headerSubtitle = (() => {
    if (activeToday === null) {
      return null;
    }

    const formatted = moneyFormat.formatHourlyRate(activeToday.amount);

    if (Equal.equals(activeToday.source, target)) {
      return `Current rate: ${formatted}`;
    }

    return projectClientName === null
      ? `Inherited rate: ${formatted}`
      : `Inherited from ${projectClientName}: ${formatted}`;
  })();

  const formSchema = makeHourlyRateFormSchema({
    existingEffectiveFroms,
    editingEffectiveFrom,
  });

  const defaultValues: typeof formSchema.Encoded =
    payload.kind === "update"
      ? {
          fromBeginning: payload.hourlyRate.effectiveFrom === null,
          effectiveFrom: payload.hourlyRate.effectiveFrom ?? today,
          rateMode: payload.hourlyRate.amount === null ? "inherited" : "amount",
          amount: Schema.encodeSync(HourlyRateInput)(payload.hourlyRate.amount),
        }
      : {
          fromBeginning: !payload.hasExistingEntries && !hasOtherBaseRate,
          effectiveFrom: today,
          rateMode: "amount",
          amount: "",
        };

  const form = useWorkspaceForm({
    schema: formSchema,
    defaultValues,
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      let nextHourlyRate: HourlyRate;

      if (value.fromBeginning) {
        const amount = yield* Schema.decodeEffect(HourlyRateInput)(
          value.amount
        ).pipe(Effect.orDie);

        if (amount === null) {
          return;
        }

        nextHourlyRate = {
          target,
          effectiveFrom: null,
          amount,
        };
      } else {
        const amount =
          value.rateMode === "inherited"
            ? null
            : yield* Schema.decodeEffect(HourlyRateInput)(value.amount).pipe(
                Effect.orDie
              );

        nextHourlyRate = {
          target,
          effectiveFrom: value.effectiveFrom,
          amount,
        };
      }

      const isUpdateWithDateChange =
        payload.kind === "update" &&
        !Equal.equals(
          payload.hourlyRate.effectiveFrom,
          nextHourlyRate.effectiveFrom
        );

      const writeEffect = isUpdateWithDateChange
        ? mutateWorkspace([
            DeleteHourlyRateCommand.make({
              target,
              effectiveFrom: payload.hourlyRate.effectiveFrom,
            }),
            SetHourlyRateCommand.make({
              hourlyRate: nextHourlyRate,
            }),
          ]).pipe(Effect.asVoid)
        : mutateWorkspace(
            SetHourlyRateCommand.make({
              hourlyRate: nextHourlyRate,
            })
          ).pipe(Effect.asVoid);

      yield* withExitToast(writeEffect, {
        success: payload.kind === "update" ? "Rate updated" : "Rate saved",
        failure: "Couldn't save rate",
        errorMessages,
      });

      if (isMounted()) {
        hourlyRateDialogHandle.close();
      }
    }),
  });

  const fallbackActionLabel = HourlyRateTarget.match(target, {
    Client: () => "Clear rate instead",
    Project: () =>
      projectClientName === null
        ? "Clear rate instead"
        : `Use ${projectClientName} rate instead`,
  });

  const { title: dialogTitle, submitLabel } = getDialogCopy(payload, target);

  return (
    <form.AppForm>
      <form.Form>
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div {...stylex.props(styles.body)}>
            {headerSubtitle !== null && (
              <DialogDescription>{headerSubtitle}</DialogDescription>
            )}
            <form.Subscribe
              selector={(state) => ({
                fromBeginning: state.values.fromBeginning,
                effectiveFrom: state.values.effectiveFrom,
                rateMode: state.values.rateMode,
                amount: state.values.amount,
              })}
            >
              {({ fromBeginning, effectiveFrom, rateMode, amount }) => {
                const effectiveDate = fromBeginning
                  ? null
                  : CalendarDate.make(effectiveFrom);

                const lookupDay = effectiveDate ?? today;

                const inherited = resolveInheritedHourlyRateAt(
                  hourlyRates,
                  context,
                  lookupDay
                );

                const inheritedRate = inherited?.amount ?? null;

                const priorRate =
                  effectiveDate === null
                    ? null
                    : (resolveEffectiveHourlyRateAt(
                        hourlyRates,
                        context,
                        previousCalendarDay(effectiveDate)
                      )?.amount ?? null);

                const notice = buildOverrideNotice({
                  target,
                  effectiveDate,
                  hourlyRates,
                  projects,
                });

                const isAmountShown = fromBeginning || rateMode === "amount";
                const isDatedAmount = !fromBeginning && isAmountShown;
                const isDatedInherited = !fromBeginning && !isAmountShown;

                return (
                  <>
                    {fromBeginning && (
                      <form.AppField
                        name="amount"
                        children={(field) => (
                          <field.HourlyRate
                            label={{ children: "Hourly rate" }}
                            currency={settings.currency}
                            inheritedHourlyRate={inheritedRate}
                          />
                        )}
                      />
                    )}

                    {isDatedAmount && (
                      <div {...stylex.props(styles.row)}>
                        <form.AppField
                          name="amount"
                          children={(field) => (
                            <field.HourlyRate
                              label={{ children: "Hourly rate" }}
                              currency={settings.currency}
                              inheritedHourlyRate={inheritedRate}
                            />
                          )}
                        />
                        <form.AppField
                          name="effectiveFrom"
                          children={(field) => (
                            <field.DayPicker
                              label={{ children: "Effective from" }}
                            />
                          )}
                        />
                      </div>
                    )}

                    {isDatedInherited && (
                      <form.AppField
                        name="effectiveFrom"
                        children={(field) => (
                          <field.DayPicker
                            label={{ children: "Effective from" }}
                          />
                        )}
                      />
                    )}

                    <ImpactSentence
                      fromBeginning={fromBeginning}
                      rateMode={rateMode}
                      amountText={amount}
                      effectiveDate={effectiveDate}
                      target={target}
                      clientName={projectClientName}
                      inheritedRate={inheritedRate}
                      priorRate={priorRate}
                      nextDatedStart={nextDatedStart}
                      moneyFormat={moneyFormat}
                    />

                    {notice !== null && (
                      <p {...stylex.props(styles.impact)}>{notice}</p>
                    )}

                    <div {...stylex.props(styles.moreLinks)}>
                      {!fromBeginning && (
                        <button
                          type="button"
                          onClick={() => {
                            form.setFieldValue(
                              "rateMode",
                              rateMode === "amount" ? "inherited" : "amount"
                            );
                          }}
                          {...stylex.props(styles.textLink, focusStyles.ring)}
                        >
                          {rateMode === "amount"
                            ? fallbackActionLabel
                            : "Enter a custom rate instead"}
                        </button>
                      )}

                      {!hasOtherBaseRate && (
                        <button
                          type="button"
                          onClick={() => {
                            const isFromBeginning = !fromBeginning;
                            form.setFieldValue(
                              "fromBeginning",
                              isFromBeginning
                            );

                            if (isFromBeginning) {
                              form.setFieldValue("rateMode", "amount");
                            }
                          }}
                          {...stylex.props(styles.textLink, focusStyles.ring)}
                        >
                          {fromBeginning
                            ? "Pick a start date instead"
                            : "Apply from the beginning"}
                        </button>
                      )}
                    </div>
                  </>
                );
              }}
            </form.Subscribe>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost">Cancel</Button>} />
          <form.SubmitButton variant="primary">{submitLabel}</form.SubmitButton>
        </DialogFooter>
      </form.Form>
    </form.AppForm>
  );
}

export function HourlyRateDialog() {
  return (
    <Dialog handle={hourlyRateDialogHandle}>
      {({ payload }) =>
        payload && (
          <AppDialogContent>
            <Suspense fallback={<PendingIndicator />}>
              <HourlyRateDialogForm payload={payload} />
            </Suspense>
          </AppDialogContent>
        )
      }
    </Dialog>
  );
}
