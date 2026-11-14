import {
  CostRateTarget,
  CurrencyCode,
  HourlyRateTarget,
  ownCostRate,
  ownHourlyRate,
  SetCostRateCommand,
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import { WorkspaceMemberId } from "@recount/kernel";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { Array, Record, Schema } from "effect";

import { getBillingQuery } from "#atoms/billing.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { HourlyRateInput } from "#lib/amount-input.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { currencySymbol } from "#lib/utils/money-format.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

const BillingForm = Schema.Struct({
  currency: CurrencyCode,
  defaultRate: HourlyRateInput,
  defaultCostRate: HourlyRateInput,
  memberCostRates: Schema.Record(WorkspaceMemberId, HourlyRateInput),
});

const currencyItems = Intl.supportedValuesOf("currency").map((code) => {
  const currency = CurrencyCode.make(code);

  return {
    value: currency,
    label: `${new Intl.DisplayNames(undefined, { type: "currency" }).of(currency) ?? currency} (${currency})`,
  };
});

const styles = stylex.create({
  form: {
    gap: $spacing[8],
    display: "flex",
    flexDirection: "column",
  },
});

const workspaceTarget = HourlyRateTarget.cases.Workspace.make({});
const workspaceCostTarget = CostRateTarget.cases.Workspace.make({});

const memberCostTarget = (workspaceMemberId: WorkspaceMemberId) =>
  CostRateTarget.cases.WorkspaceMember.make({ workspaceMemberId });

export function BillingSettingsPage() {
  const exitToast = useExitToast();
  const billing = useWorkspaceAtomSuspense(getBillingQuery);
  const members = useWorkspaceAtomSuspense(listWorkspaceMembersQuery);

  const { pushCommands } = usePushCommands();

  const baseline = {
    currency: billing.settings.currency,
    defaultRate: ownHourlyRate(billing.hourlyRates, workspaceTarget),
    defaultCostRate: ownCostRate(billing.costRates, workspaceCostTarget),
    memberCostRates: Record.fromEntries(
      members.map((member) => [
        member.id,
        ownCostRate(billing.costRates, memberCostTarget(member.id)),
      ])
    ),
  };

  const defaultValues = Schema.encodeSync(BillingForm)(baseline);

  const form = useAppForm({
    formId: "update-billing",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(BillingForm),
    },
    onSubmit: async ({ value }) => {
      const decoded = await appRuntime.runPromise(
        Schema.decodeEffect(BillingForm)(value)
      );

      const { currency, defaultRate, defaultCostRate } = changedValues(
        baseline,
        decoded
      );

      const changedMemberCostRates = changedValues(
        baseline.memberCostRates,
        decoded.memberCostRates
      );

      const commands = [
        ...(currency === undefined
          ? []
          : [
              UpdateBillingSettingsCommand.make({
                input: { patch: { currency } },
              }),
            ]),
        ...(defaultRate === undefined
          ? []
          : [
              SetHourlyRateCommand.make({
                input: { target: workspaceTarget, amount: defaultRate },
              }),
            ]),
        ...(defaultCostRate === undefined
          ? []
          : [
              SetCostRateCommand.make({
                input: { target: workspaceCostTarget, amount: defaultCostRate },
              }),
            ]),
        ...members.flatMap((member) => {
          if (!(member.id in changedMemberCostRates)) {
            return [];
          }

          return [
            SetCostRateCommand.make({
              input: {
                target: memberCostTarget(member.id),
                amount: decoded.memberCostRates[member.id] ?? null,
              },
            }),
          ];
        }),
      ];

      if (!Array.isArrayNonEmpty(commands)) {
        return;
      }

      const exit = await pushCommands(commands);

      exitToast(exit, {
        success: "Billing updated",
        failure: "Couldn't update billing",
        errorMessages: {
          "workspace-member/WorkspaceMemberNotFoundError":
            "A member no longer exists.",
        },
      });
    },
  });

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Billing">
          <form.AppForm>
            <form.Form {...stylex.props(styles.form)}>
              <form.Subscribe
                selector={(state) =>
                  Schema.decodeSync(BillingForm.fields.currency)(
                    state.values.currency
                  )
                }
                children={(currency) => (
                  <>
                    <SettingsSection title="Workspace">
                      <SettingsGroup>
                        <SettingsGroupRow>
                          <form.AppField
                            name="currency"
                            children={(field) => (
                              <field.Combobox
                                layout="horizontal"
                                label={{ children: "Currency" }}
                                combobox={{ items: currencyItems }}
                              />
                            )}
                          />
                        </SettingsGroupRow>
                        <SettingsGroupRow>
                          <form.AppField
                            name="defaultRate"
                            children={(field) => (
                              <field.InputGroup
                                layout="horizontal"
                                label={{ children: "Default rate" }}
                                description={{
                                  children:
                                    "Applies to clients and projects without a rate of their own.",
                                }}
                                prefix={currencySymbol(currency)}
                                suffix="per hour"
                              />
                            )}
                          />
                        </SettingsGroupRow>
                      </SettingsGroup>
                    </SettingsSection>
                    <SettingsSection
                      title="Cost rates"
                      description="What an hour of each person costs the workspace. Project budgets count tracked time at these rates."
                    >
                      <SettingsGroup>
                        <SettingsGroupRow>
                          <form.AppField
                            name="defaultCostRate"
                            children={(field) => (
                              <field.InputGroup
                                layout="horizontal"
                                label={{ children: "Default cost rate" }}
                                description={{
                                  children:
                                    "Applies to people without a cost rate of their own.",
                                }}
                                prefix={currencySymbol(currency)}
                                suffix="per hour"
                              />
                            )}
                          />
                        </SettingsGroupRow>
                        {members.map((member) => (
                          <SettingsGroupRow key={member.id}>
                            <form.AppField
                              name={`memberCostRates.${member.id}`}
                              children={(field) => (
                                <field.InputGroup
                                  layout="horizontal"
                                  label={{ children: member.username }}
                                  prefix={currencySymbol(currency)}
                                  suffix="per hour"
                                />
                              )}
                            />
                          </SettingsGroupRow>
                        ))}
                      </SettingsGroup>
                    </SettingsSection>
                  </>
                )}
              />
              <div>
                <form.SubmitButton>Save</form.SubmitButton>
              </div>
            </form.Form>
          </form.AppForm>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
