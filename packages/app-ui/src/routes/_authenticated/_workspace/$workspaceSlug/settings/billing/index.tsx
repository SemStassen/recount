import {
  CurrencyCode,
  HourlyRateTarget,
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import { WorkspaceMemberId } from "@recount/kernel";
import { Form } from "@recount/ui/form";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import { getBillingQuery } from "#atoms/billing.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { HourlyRateInput } from "#features/billing/hourly-rate-input.ts";
import {
  isSameHourlyRate,
  ownHourlyRate,
} from "#features/billing/hourly-rates.ts";
import { usePushCommand } from "#hooks/use-push-command.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { failureMessage, sharedFailureMessage } from "#lib/failure-message.ts";
import { appRuntime } from "#runtime/runtime.ts";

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
  memberRates: Schema.Record(WorkspaceMemberId, HourlyRateInput),
});

const currencyNames = new Intl.DisplayNames(undefined, { type: "currency" });

const currencyItems = Intl.supportedValuesOf("currency").map((code) => {
  const currency = CurrencyCode.make(code);

  return {
    value: currency,
    label: `${currencyNames.of(currency) ?? currency} (${currency})`,
  };
});

const encodeHourlyRate = Schema.encodeSync(HourlyRateInput);

const workspaceTarget = HourlyRateTarget.cases.Workspace.make({});

const memberTarget = (workspaceMemberId: WorkspaceMemberId) =>
  HourlyRateTarget.cases.WorkspaceMember.make({ workspaceMemberId });

function RouteComponent() {
  const toastManager = useToastManager();
  const billing = useWorkspaceAtomSuspense(getBillingQuery);
  const members = useWorkspaceAtomSuspense(listWorkspaceMembersQuery);

  const pushCommand = usePushCommand();

  const defaultValues: typeof BillingForm.Encoded = {
    currency: billing.settings.currency,
    workspaceRate: encodeHourlyRate(
      ownHourlyRate(billing.hourlyRates, workspaceTarget)
    ),
    memberRates: Object.fromEntries(
      members.map((member) => [
        member.id,
        encodeHourlyRate(
          ownHourlyRate(billing.hourlyRates, memberTarget(member.id))
        ),
      ])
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
      const { currency, workspaceRate, memberRates } =
        await appRuntime.runPromise(Schema.decodeEffect(BillingForm)(value));

      const changedRates = [
        { target: workspaceTarget, amount: workspaceRate },
        ...members.map((member) => ({
          target: memberTarget(member.id),
          amount: memberRates[member.id] ?? null,
        })),
      ].filter(
        ({ target, amount }) =>
          !isSameHourlyRate(ownHourlyRate(billing.hourlyRates, target), amount)
      );

      const saveCurrency = async () => {
        const exit = await pushCommand(
          UpdateBillingSettingsCommand.make({ input: { patch: { currency } } })
        );

        return Exit.isFailure(exit) ? sharedFailureMessage(exit.cause) : null;
      };

      const saveRate = async (change: (typeof changedRates)[number]) => {
        const exit = await pushCommand(
          SetHourlyRateCommand.make({ input: change })
        );

        return Exit.isFailure(exit)
          ? failureMessage(exit.cause, {
              "workspace-member/WorkspaceMemberNotFoundError":
                "A member is no longer in this workspace.",
            })
          : null;
      };

      // Each save is independent, so they run together and the first failure is shown.
      const failures = await Promise.all([
        currency === billing.settings.currency ? null : saveCurrency(),
        ...changedRates.map(saveRate),
      ]);

      const failure = failures.find((message) => message !== null);

      if (failure !== undefined) {
        toastManager.add({
          type: "error",
          title: "Couldn't update billing",
          description: failure,
        });

        return;
      }

      toastManager.add({ type: "success", title: "Billing updated" });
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
              selector={(state) => ({
                currency: CurrencyCode.make(state.values.currency),
                workspaceRate: state.values.workspaceRate,
              })}
              children={({ currency, workspaceRate }) => (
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
                          name="workspaceRate"
                          children={(field) => (
                            <field.HourlyRate
                              layout="horizontal"
                              label={{ children: "Default rate" }}
                              description={{
                                children:
                                  "Applies to members and projects without a rate of their own.",
                              }}
                              currency={currency}
                            />
                          )}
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
                          <form.AppField
                            name={`memberRates.${member.id}`}
                            children={(field) => (
                              <field.HourlyRate
                                layout="horizontal"
                                label={{ children: member.username }}
                                currency={currency}
                                placeholder={workspaceRate}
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
            <form.AppForm>
              <form.SubmitButton>Save</form.SubmitButton>
            </form.AppForm>
          </Form>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
