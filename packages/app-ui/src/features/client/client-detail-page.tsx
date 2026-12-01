import {
  effectiveHourlyRate,
  HourlyRateTarget,
  ownHourlyRate,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import { Client, UpdateClientCommand } from "@recount/domain/client";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi } from "@tanstack/react-router";
import { Array, Option, Schema, Effect } from "effect";

import { getManageableBillingQuery } from "#atoms/billing.ts";
import { getClientQuery } from "#atoms/client.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { ActionButton } from "#components/action-button.tsx";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { useAppForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageToolbar,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { useActionScope } from "#hooks/use-action-scope.ts";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";
import { HourlyRateInput } from "#lib/amount-input.ts";
import { showExitToast } from "#runtime/action-services.ts";
import { changedValues } from "#utils/changed-values.ts";

import { clientActions } from "./client-actions.ts";

const UpdateClientForm = Schema.Struct({
  name: Client.fields.name,
  hourlyRate: HourlyRateInput,
});

const clientRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/clients/$clientId/"
);

const styles = stylex.create({
  fields: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
  properties: {
    gap: $spacing[6],
    display: "flex",
    flexWrap: "wrap",
  },
});

export function ClientDetailPage() {
  const { clientId } = clientRoute.useParams();

  const client = useWorkspaceAtomSuspense((workspaceId) =>
    getClientQuery(workspaceId, { id: clientId })
  );

  const manageableBilling = useWorkspaceAtomSuspense(getManageableBillingQuery);

  const rateTarget = HourlyRateTarget.cases.Client.make({
    clientId: client.id,
  });

  const clientHourlyRate = Option.match(manageableBilling, {
    onNone: () => null,
    onSome: ({ hourlyRates }) => ownHourlyRate(hourlyRates, rateTarget),
  });

  useActionScope(client.id, client.name, clientActions, client);

  const form = useAppForm({
    formId: "update-client",
    schema: UpdateClientForm,
    defaultValues: {
      name: client.name,
      hourlyRate: Schema.encodeSync(HourlyRateInput)(clientHourlyRate),
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const { hourlyRate, ...patch } = changedValues(
        { ...client, hourlyRate: clientHourlyRate },
        value
      );

      const commands = [
        ...(Object.keys(patch).length === 0
          ? []
          : [UpdateClientCommand.make({ clientId: client.id, patch })]),
        ...(hourlyRate === undefined
          ? []
          : [
              SetHourlyRateCommand.make({
                target: rateTarget,
                amount: hourlyRate,
              }),
            ]),
      ];

      if (!Array.isArrayNonEmpty(commands)) {
        return;
      }

      const exit = yield* Effect.exit(mutateWorkspace(commands));

      yield* showExitToast(exit, {
        success: "Client updated",
        failure: "Couldn't update client",
        errorMessages: {
          "client/ClientNotFoundError": "This client no longer exists.",
        },
      });
    }),
  });

  return (
    <form.AppForm>
      <AppPage render={<form.Form />}>
        <AppPageHeader>
          <AppPageHeaderStart>
            <AppBreadcrumbs
              links={[
                {
                  label: "Clients",
                  linkOptions: {
                    from: "/$workspaceSlug",
                    to: "/$workspaceSlug/clients",
                  },
                },
              ]}
              page={client.name}
            />
          </AppPageHeaderStart>
          <AppPageHeaderEnd>
            {clientActions.map((action) => (
              <ActionButton
                key={action.id}
                action={action}
                subject={client}
                variant="ghost"
              />
            ))}
          </AppPageHeaderEnd>
        </AppPageHeader>
        <AppPageToolbar>
          <form.SubmitButton variant="primary" size="sm">
            Update client
          </form.SubmitButton>
        </AppPageToolbar>
        <AppPageContent width="wide">
          <div {...stylex.props(styles.fields)}>
            <form.AppField
              name="name"
              children={(field) => (
                <field.Input
                  label={{
                    children: "Name",
                    xstyle: a11yStyles.visuallyHidden,
                  }}
                  input={{ type: "text", size: "xl", variant: "ghost" }}
                />
              )}
            />
            <div {...stylex.props(styles.properties)}>
              {Option.match(manageableBilling, {
                onNone: () => null,
                onSome: ({ settings, hourlyRates }) => (
                  <form.AppField
                    name="hourlyRate"
                    children={(field) => (
                      <field.HourlyRate
                        label={{ children: "Rate" }}
                        currency={settings.currency}
                        inheritedHourlyRate={effectiveHourlyRate(hourlyRates, {
                          projectId: null,
                          clientId: null,
                        })}
                      />
                    )}
                  />
                ),
              })}
            </div>
          </div>
        </AppPageContent>
      </AppPage>
    </form.AppForm>
  );
}
