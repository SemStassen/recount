import {
  effectiveHourlyRate,
  HourlyRateTarget,
  ownHourlyRate,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import type { CurrencyCode } from "@recount/domain/billing";
import { Client, UpdateClientCommand } from "@recount/domain/client";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Array, Option, Schema } from "effect";

import { getManageableBillingQuery } from "#atoms/billing.ts";
import { getClientQuery } from "#atoms/clients.ts";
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
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { amountFieldCurrency, makeAmountInputs } from "#lib/amount-input.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

import { deleteClientDialogHandle } from "./delete-client-dialog.tsx";
import { useClientArchive } from "./use-client-archive.ts";

function makeUpdateClientForm(currency: CurrencyCode) {
  return Schema.Struct({
    name: Client.fields.name,
    hourlyRate: makeAmountInputs(currency).HourlyRateInput,
  });
}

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
  const exitToast = useExitToast();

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

  const updateClientForm = makeUpdateClientForm(
    amountFieldCurrency(manageableBilling)
  );

  const update = usePushCommands();

  const clientArchive = useClientArchive();

  const defaultValues: typeof updateClientForm.Encoded = {
    name: client.name,
    hourlyRate: Schema.encodeSync(updateClientForm.fields.hourlyRate)(
      clientHourlyRate
    ),
  };

  const form = useAppForm({
    formId: "update-client",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(updateClientForm),
    },
    onSubmit: async ({ value }) => {
      const decoded = await appRuntime.runPromise(
        Schema.decodeEffect(updateClientForm)(value)
      );

      const { hourlyRate, ...patch } = changedValues(
        { ...client, hourlyRate: clientHourlyRate },
        decoded
      );

      const commands = [
        ...(Object.keys(patch).length === 0
          ? []
          : [UpdateClientCommand.make({ input: { id: client.id, patch } })]),
        ...(hourlyRate === undefined
          ? []
          : [
              SetHourlyRateCommand.make({
                input: { target: rateTarget, amount: hourlyRate },
              }),
            ]),
      ];

      if (!Array.isArrayNonEmpty(commands)) {
        return;
      }

      const exit = await update.pushCommands(commands);

      exitToast(exit, {
        success: "Client updated",
        failure: "Couldn't update client",
        errorMessages: {
          "client/ClientNotFoundError": "This client no longer exists.",
        },
      });
    },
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
            {client.archivedAt == null ? (
              <Button
                variant="ghost"
                disabled={clientArchive.isPending}
                onClick={() => {
                  void clientArchive.archive(client.id);
                }}
              >
                <Icons.Archive />
                Archive
              </Button>
            ) : (
              <Button
                variant="ghost"
                disabled={clientArchive.isPending}
                onClick={() => {
                  void clientArchive.unarchive(client.id);
                }}
              >
                <Icons.Unarchive />
                Unarchive
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => {
                deleteClientDialogHandle.openWithPayload(client.id);
              }}
            >
              <Icons.Delete />
              Delete
            </Button>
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
