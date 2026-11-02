import {
  CurrencyCode,
  HourlyRateTarget,
  ownHourlyRate,
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import { Form } from "@recount/ui/form";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { Array, Exit, Schema } from "effect";

import { getBillingQuery } from "#atoms/billing.ts";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { HourlyRateInput } from "#features/billing/hourly-rate-input.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { currencySymbol } from "#lib/utils/money-format.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

import { SettingsContent } from "../-components/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "../-components/settings-group.tsx";
import { SettingsSection } from "../-components/settings-section.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/billing/"
)({
  component: RouteComponent,
});

const BillingForm = Schema.Struct({
  currency: CurrencyCode,
  workspaceRate: HourlyRateInput,
});

const currencyItems = Intl.supportedValuesOf("currency").map((code) => {
  const currency = CurrencyCode.make(code);

  return {
    value: currency,
    label: `${new Intl.DisplayNames(undefined, { type: "currency" }).of(currency) ?? currency} (${currency})`,
  };
});

const workspaceTarget = HourlyRateTarget.cases.Workspace.make({});

function RouteComponent() {
  const exitToast = useExitToast();
  const billing = useWorkspaceAtomSuspense(getBillingQuery);

  const pushCommands = usePushCommands();

  const defaultValues: typeof BillingForm.Encoded = {
    currency: billing.settings.currency,
    workspaceRate: Schema.encodeSync(HourlyRateInput)(
      ownHourlyRate(billing.hourlyRates, workspaceTarget)
    ),
  };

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

      const { currency, workspaceRate } = changedValues(
        {
          currency: billing.settings.currency,
          workspaceRate: ownHourlyRate(billing.hourlyRates, workspaceTarget),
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
        ...(workspaceRate === undefined
          ? []
          : [
              SetHourlyRateCommand.make({
                input: { target: workspaceTarget, amount: workspaceRate },
              }),
            ]),
      ];

      const exit = Array.isArrayNonEmpty(commands)
        ? await pushCommands(commands)
        : Exit.void;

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
          <Form
            onSubmit={(e) => {
              e.preventDefault();
              void form.handleSubmit();
            }}
          >
            <form.Subscribe
              selector={(state) =>
                Schema.decodeSync(BillingForm.fields.currency)(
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
                        name="workspaceRate"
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
              )}
            />
            <form.AppForm>
              <form.SubmitButton>Save</form.SubmitButton>
            </form.AppForm>
          </Form>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
