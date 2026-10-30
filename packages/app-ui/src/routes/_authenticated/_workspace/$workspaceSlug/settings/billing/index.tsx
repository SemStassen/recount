import {
  BillingSettings,
  CurrencyCode,
  HourlyRateTarget,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import { createFileRoute } from "@tanstack/react-router";
import { Schema } from "effect";

import { getBillingQuery } from "#atoms/billing.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { HourlyRateField } from "#features/billing/hourly-rate-field.tsx";
import { HourlyRateInput } from "#features/billing/hourly-rate-input.ts";
import { ownHourlyRate } from "#features/billing/hourly-rates.ts";
import { useCommitForm } from "#hooks/use-commit-form.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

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

const BillingSettingsFields = Schema.Struct({
  currency: BillingSettings.fields.currency,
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

function RouteComponent() {
  const billing = useWorkspaceAtomSuspense(getBillingQuery);
  const members = useWorkspaceAtomSuspense(listWorkspaceMembersQuery);

  const { currency } = billing.settings;

  const workspaceRate = Schema.encodeSync(HourlyRateInput)(
    ownHourlyRate(billing.hourlyRates, workspaceTarget)
  );

  const form = useCommitForm({
    formId: "update-billing-settings",
    schema: BillingSettingsFields,
    value: billing.settings,
    toCommand: (patch) =>
      UpdateBillingSettingsCommand.make({ input: { patch } }),
    failureTitle: "Couldn't update currency",
    failureMessages: {},
  });

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Billing">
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
                <HourlyRateField
                  layout="horizontal"
                  label={{ children: "Default rate" }}
                  description={{
                    children:
                      "Applies to members and projects without a rate of their own.",
                  }}
                  target={workspaceTarget}
                  hourlyRates={billing.hourlyRates}
                  currency={currency}
                />
              </SettingsGroupRow>
            </SettingsGroup>
          </SettingsSection>
          <SettingsSection
            title="Member rates"
            description="A project rate applies before a member rate."
          >
            <SettingsGroup>
              {members.map((member) => (
                <SettingsGroupRow key={member.id}>
                  <HourlyRateField
                    layout="horizontal"
                    label={{ children: member.username }}
                    target={HourlyRateTarget.cases.WorkspaceMember.make({
                      workspaceMemberId: member.id,
                    })}
                    hourlyRates={billing.hourlyRates}
                    currency={currency}
                    placeholder={workspaceRate}
                  />
                </SettingsGroupRow>
              ))}
            </SettingsGroup>
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
