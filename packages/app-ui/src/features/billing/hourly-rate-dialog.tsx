import type { HourlyRate, HourlyRateAmount } from "@recount/domain/billing";
import {
  DeleteHourlyRateCommand,
  hasHourlyRateOverrideFrom,
  hourlyRatesForTarget,
  HourlyRateTarget,
  ownHourlyRateAt,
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import {
  $color,
  $fontSize,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Effect, Equal, Option, Schema } from "effect";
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
import { currentDate } from "#lib/date-time.ts";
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

function makeHourlyRateFormSchema({
  existingEffectiveFroms,
  editingEffectiveFrom,
}: {
  readonly existingEffectiveFroms: ReadonlyArray<CalendarDate | null>;
  readonly editingEffectiveFrom: CalendarDate | null | undefined;
}) {
  return Schema.Struct({
    effectiveMode: Schema.Literals(["always", "from-date"]),
    effectiveFrom: CalendarDate,
    rateMode: Schema.Literals(["amount", "inherited"]),
    // Validated conditionally below so hidden invalid input does not block switching to inherited.
    amount: Schema.String,
  }).check(
    Schema.makeFilter(({ effectiveMode, effectiveFrom }) => {
      const nextEffectiveFrom =
        effectiveMode === "always" ? null : effectiveFrom;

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

      return effectiveMode === "always"
        ? {
            path: ["effectiveMode"],
            issue: "A starting rate already exists. Edit it instead.",
          }
        : {
            path: ["effectiveFrom"],
            issue: "A rate already exists for this date.",
          };
    }),
    Schema.makeFilter(({ effectiveMode, rateMode, amount }) => {
      const isAmountRequired =
        effectiveMode === "always" || rateMode === "amount";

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
  notice: {
    padding: $spacing[3],
    borderColor: $color.border,
    borderRadius: $radius.md,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: $color.muted,
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
    lineHeight: 1.5,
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
  clients,
  projects,
}: {
  readonly target: HourlyRateTarget;
  readonly effectiveDate: CalendarDate | null;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly clients: ReadonlyArray<{
    readonly id: ClientId;
    readonly name: string;
    readonly archivedAt: unknown;
  }>;
  readonly projects: ReadonlyArray<{
    readonly id: ProjectId;
    readonly clientId: ClientId | null;
    readonly name: string;
    readonly archivedAt: unknown;
  }>;
}): string | null {
  return HourlyRateTarget.match(target, {
    Project: () => null,
    Client: ({ clientId }) => {
      const overridden = projects.filter(
        (project) =>
          project.archivedAt === null &&
          project.clientId === clientId &&
          hasHourlyRateOverrideFrom(
            hourlyRates,
            HourlyRateTarget.cases.Project.make({ projectId: project.id }),
            effectiveDate
          )
      );

      if (overridden.length === 0) {
        return null;
      }

      const noun = overridden.length === 1 ? "project has" : "projects have";
      const possessive = overridden.length === 1 ? "its" : "their";

      return `${overridden.length} ${noun} ${possessive} own rate for some or all of this period: ${formatNameList(overridden.map((p) => p.name))}.`;
    },
    Workspace: () => {
      const overriddenClients = clients.filter(
        (client) =>
          client.archivedAt === null &&
          hasHourlyRateOverrideFrom(
            hourlyRates,
            HourlyRateTarget.cases.Client.make({ clientId: client.id }),
            effectiveDate
          )
      );

      const overriddenProjects = projects.filter(
        (project) =>
          project.archivedAt === null &&
          hasHourlyRateOverrideFrom(
            hourlyRates,
            HourlyRateTarget.cases.Project.make({ projectId: project.id }),
            effectiveDate
          )
      );

      const totalCount = overriddenClients.length + overriddenProjects.length;

      if (totalCount === 0) {
        return null;
      }

      const parts: Array<string> = [];

      if (overriddenClients.length > 0) {
        parts.push(
          `${overriddenClients.length} ${overriddenClients.length === 1 ? "client" : "clients"}`
        );
      }

      if (overriddenProjects.length > 0) {
        parts.push(
          `${overriddenProjects.length} ${overriddenProjects.length === 1 ? "project" : "projects"}`
        );
      }

      const verb = totalCount === 1 ? "has" : "have";
      const possessive = totalCount === 1 ? "its" : "their";

      const allNames = [
        ...overriddenClients.map((c) => c.name),
        ...overriddenProjects.map((p) => p.name),
      ];

      return `${parts.join(" and ")} ${verb} ${possessive} own rate for some or all of this period: ${formatNameList(allNames)}.`;
    },
  });
}

function resolveInheritedRate({
  target,
  hourlyRates,
  projects,
  day,
}: {
  readonly target: HourlyRateTarget;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly projects: ReadonlyArray<{
    readonly id: ProjectId;
    readonly clientId: ClientId | null;
  }>;
  readonly day: CalendarDate;
}): HourlyRateAmount | null {
  return HourlyRateTarget.match(target, {
    Workspace: () => null,
    Client: () =>
      ownHourlyRateAt(
        hourlyRates,
        HourlyRateTarget.cases.Workspace.make({}),
        day
      ),
    Project: ({ projectId }) => {
      const project = projects.find((p) => p.id === projectId);

      if (project?.clientId != null) {
        const clientRate = ownHourlyRateAt(
          hourlyRates,
          HourlyRateTarget.cases.Client.make({ clientId: project.clientId }),
          day
        );

        if (clientRate !== null) {
          return clientRate;
        }
      }

      return ownHourlyRateAt(
        hourlyRates,
        HourlyRateTarget.cases.Workspace.make({}),
        day
      );
    },
  });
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

  const target =
    payload.kind === "update" ? payload.hourlyRate.target : payload.target;

  const existingEffectiveFroms = hourlyRatesForTarget(hourlyRates, target).map(
    ({ effectiveFrom }) => effectiveFrom
  );

  const formSchema = makeHourlyRateFormSchema({
    existingEffectiveFroms,
    editingEffectiveFrom:
      payload.kind === "update" ? payload.hourlyRate.effectiveFrom : undefined,
  });

  const defaultValues: typeof formSchema.Encoded =
    payload.kind === "update"
      ? {
          effectiveMode:
            payload.hourlyRate.effectiveFrom === null ? "always" : "from-date",
          effectiveFrom: payload.hourlyRate.effectiveFrom ?? today,
          rateMode: payload.hourlyRate.amount === null ? "inherited" : "amount",
          amount: Schema.encodeSync(HourlyRateInput)(payload.hourlyRate.amount),
        }
      : {
          effectiveMode: payload.hasExistingEntries ? "from-date" : "always",
          effectiveFrom: today,
          rateMode: "amount",
          amount: "",
        };

  const form = useWorkspaceForm({
    schema: formSchema,
    defaultValues,
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      let nextHourlyRate: HourlyRate;

      if (value.effectiveMode === "always") {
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

  const inheritedLabel = HourlyRateTarget.match(target, {
    Workspace: () => "Clear default rate",
    Client: () => "Use inherited rate",
    Project: () => "Use inherited rate",
  });

  return (
    <form.AppForm>
      <form.Form>
        <DialogHeader>
          <DialogTitle>
            {payload.kind === "update" ? "Edit rate" : "Set hourly rate"}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div {...stylex.props(styles.body)}>
            <form.AppField
              name="effectiveMode"
              children={(field) => (
                <field.Select
                  label={{ children: "Effective" }}
                  select={{
                    items: [
                      { value: "always", label: "From the beginning" },
                      { value: "from-date", label: "Starting on a date" },
                    ],
                  }}
                />
              )}
            />
            <form.Subscribe
              selector={(state) => ({
                effectiveMode: state.values.effectiveMode,
                effectiveFrom: state.values.effectiveFrom,
                rateMode: state.values.rateMode,
              })}
            >
              {({ effectiveMode, effectiveFrom, rateMode }) => {
                const effectiveDate =
                  effectiveMode === "always"
                    ? null
                    : CalendarDate.make(effectiveFrom);

                const lookupDay = effectiveDate ?? today;

                const inheritedRate = resolveInheritedRate({
                  target,
                  hourlyRates,
                  projects,
                  day: lookupDay,
                });

                const notice = buildOverrideNotice({
                  target,
                  effectiveDate,
                  hourlyRates,
                  clients,
                  projects,
                });

                const isAmountShown =
                  effectiveMode === "always" || rateMode === "amount";

                return (
                  <>
                    {effectiveMode === "from-date" && (
                      <>
                        <form.AppField
                          name="effectiveFrom"
                          children={(field) => (
                            <field.DayPicker
                              label={{ children: "Effective date" }}
                            />
                          )}
                        />
                        <form.AppField
                          name="rateMode"
                          children={(field) => (
                            <field.Select
                              label={{ children: "Rate" }}
                              select={{
                                items: [
                                  { value: "amount", label: "Set custom rate" },
                                  { value: "inherited", label: inheritedLabel },
                                ],
                              }}
                            />
                          )}
                        />
                      </>
                    )}
                    {isAmountShown && (
                      <form.AppField
                        name="amount"
                        children={(field) => (
                          <field.HourlyRate
                            label={{
                              children:
                                effectiveMode === "from-date"
                                  ? "Amount"
                                  : "Hourly rate",
                            }}
                            currency={settings.currency}
                            inheritedHourlyRate={inheritedRate}
                          />
                        )}
                      />
                    )}
                    {notice !== null && (
                      <p {...stylex.props(styles.notice)}>{notice}</p>
                    )}
                  </>
                );
              }}
            </form.Subscribe>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost">Cancel</Button>} />
          <form.SubmitButton variant="primary">Save</form.SubmitButton>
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
