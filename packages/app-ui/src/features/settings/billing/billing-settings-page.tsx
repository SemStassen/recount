import {
  BillingSettings,
  CurrencyCode,
  HourlyRateTarget,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import { Effect, Schema } from "effect";

import { getBillingQuery } from "#atoms/billing.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { HourlyRateSchedule } from "#features/billing/hourly-rate-schedule.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";
import { withExitToast } from "#runtime/with-exit-toast.ts";
import { changedValues } from "#utils/changed-values.ts";

const BillingForm = Schema.Struct({
  currency: Schema.toType(BillingSettings.fields.currency),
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
    },
    onSubmit: ({ value }) => {
      const patch = changedValues(
        { currency: billing.settings.currency },
        value
      );

      if (Object.keys(patch).length === 0) {
        return Effect.void;
      }

      return withExitToast(
        mutateWorkspace(UpdateBillingSettingsCommand.make({ patch })),
        {
          success: "Billing updated",
          failure: "Couldn't update billing",
        }
      );
    },
  });

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Billing">
          <form.AppForm>
            <form.Form>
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
                </SettingsGroup>
              </SettingsSection>
              <form.SubmitButton>Save</form.SubmitButton>
            </form.Form>
          </form.AppForm>
          <SettingsSection title="Default rate">
            <HourlyRateSchedule target={workspaceTarget} />
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
