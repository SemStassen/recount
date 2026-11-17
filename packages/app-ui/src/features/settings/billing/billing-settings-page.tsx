import {
  CurrencyCode,
  HourlyRateTarget,
  ownHourlyRate,
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import { revalidateLogic } from "@tanstack/react-form";
import { Array, Schema } from "effect";

import { getBillingQuery } from "#atoms/billing.ts";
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
import { makeAmountInputs } from "#lib/amount-input.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

function makeBillingForm(currency: CurrencyCode) {
  return Schema.Struct({
    currency: CurrencyCode,
    defaultHourlyRate: makeAmountInputs(currency).HourlyRateInput,
  });
}

const currencyItems = Intl.supportedValuesOf("currency").map((code) => {
  const currency = CurrencyCode.make(code);

  return {
    value: currency,
    label: `${new Intl.DisplayNames(undefined, { type: "currency" }).of(currency) ?? currency} (${currency})`,
  };
});

const workspaceTarget = HourlyRateTarget.cases.Workspace.make({});

export function BillingSettingsPage() {
  const exitToast = useExitToast();
  const billing = useWorkspaceAtomSuspense(getBillingQuery);

  const { pushCommands } = usePushCommands();

  const billingForm = makeBillingForm(billing.settings.currency);

  const defaultValues: typeof billingForm.Encoded = {
    currency: billing.settings.currency,
    defaultHourlyRate: Schema.encodeSync(billingForm.fields.defaultHourlyRate)(
      ownHourlyRate(billing.hourlyRates, workspaceTarget)
    ),
  };

  const form = useAppForm({
    formId: "update-billing",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(billingForm),
    },
    onSubmit: async ({ value }) => {
      const decoded = await appRuntime.runPromise(
        Schema.decodeEffect(billingForm)(value)
      );

      const { currency, defaultHourlyRate } = changedValues(
        {
          currency: billing.settings.currency,
          defaultHourlyRate: ownHourlyRate(
            billing.hourlyRates,
            workspaceTarget
          ),
        },
        decoded
      );

      const commands = [
        ...(currency === undefined
          ? []
          : [
              UpdateBillingSettingsCommand.make({
                input: { patch: { currency } },
              }),
            ]),
        ...(defaultHourlyRate === undefined
          ? []
          : [
              SetHourlyRateCommand.make({
                input: { target: workspaceTarget, amount: defaultHourlyRate },
              }),
            ]),
      ];

      if (!Array.isArrayNonEmpty(commands)) {
        return;
      }

      const exit = await pushCommands(commands);

      exitToast(exit, {
        success: "Billing updated",
        failure: "Couldn't update billing",
      });
    },
  });

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Billing">
          <form.AppForm>
            <form.Form>
              <form.Subscribe
                selector={(state) =>
                  Schema.decodeSync(billingForm.fields.currency)(
                    state.values.currency
                  )
                }
                children={(currency) => (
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
                          name="defaultHourlyRate"
                          children={(field) => (
                            <field.HourlyRate
                              layout="horizontal"
                              label={{ children: "Default rate" }}
                              inheritedHourlyRate={null}
                              description={{
                                children:
                                  "Applies to clients and projects without a rate of their own.",
                              }}
                              currency={currency}
                            />
                          )}
                        />
                      </SettingsGroupRow>
                    </SettingsGroup>
                  </SettingsSection>
                )}
              />
              <form.SubmitButton>Save</form.SubmitButton>
            </form.Form>
          </form.AppForm>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
