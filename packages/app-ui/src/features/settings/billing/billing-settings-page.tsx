import {
  BillingSettings,
  CurrencyCode,
  HourlyRateTarget,
  ownHourlyRate,
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import { Array, Schema, Effect } from "effect";

import { getBillingQuery } from "#atoms/billing.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import { HourlyRateInput } from "#lib/amount-input.ts";
import { showExitToast } from "#runtime/ui-services.ts";
import { changedValues } from "#utils/changed-values.ts";

const BillingForm = Schema.Struct({
  currency: Schema.toType(BillingSettings.fields.currency),
  defaultHourlyRate: HourlyRateInput,
});

const currencyNames = new Intl.DisplayNames(undefined, { type: "currency" });

const currencyItems = Intl.supportedValuesOf("currency").map((code) => {
  const currency = CurrencyCode.make(code);

  return {
    value: currency,
    label: `${currencyNames.of(currency) ?? currency} (${currency})`,
  };
});

const workspaceTarget = HourlyRateTarget.cases.Workspace.make({});

export function BillingSettingsPage() {
  const billing = useWorkspaceQuerySuspense(getBillingQuery);

  const form = useWorkspaceForm({
    formId: "update-billing",
    schema: BillingForm,
    defaultValues: {
      currency: billing.settings.currency,
      defaultHourlyRate: Schema.encodeSync(HourlyRateInput)(
        ownHourlyRate(billing.hourlyRates, workspaceTarget)
      ),
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const { currency, defaultHourlyRate } = changedValues(
        {
          currency: billing.settings.currency,
          defaultHourlyRate: ownHourlyRate(
            billing.hourlyRates,
            workspaceTarget
          ),
        },
        value
      );

      const commands = [
        ...(currency === undefined
          ? []
          : [
              UpdateBillingSettingsCommand.make({
                patch: { currency },
              }),
            ]),
        ...(defaultHourlyRate === undefined
          ? []
          : [
              SetHourlyRateCommand.make({
                target: workspaceTarget,
                amount: defaultHourlyRate,
              }),
            ]),
      ];

      if (!Array.isArrayNonEmpty(commands)) {
        return;
      }

      const exit = yield* Effect.exit(mutateWorkspace(commands));

      yield* showExitToast(exit, {
        success: "Billing updated",
        failure: "Couldn't update billing",
      });
    }),
  });

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Billing">
          <form.AppForm>
            <form.Form>
              <form.Subscribe
                selector={(state) => state.values.currency}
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
