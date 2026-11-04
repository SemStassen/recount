import {
  effectiveHourlyRate,
  HourlyRateTarget,
  ownHourlyRate,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import { Client, UpdateClientCommand } from "@recount/domain/client";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Array, Option, Schema } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { getClientQuery } from "#atoms/clients.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { useAppForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { HourlyRateInput } from "#lib/hourly-rate-input.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { makeMoneyFormat } from "#lib/utils/money-format.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

import { deleteClientDialogHandle } from "./delete-client-dialog.tsx";
import { useClientArchive } from "./use-client-archive.ts";

const UpdateClientForm = Schema.Struct({
  name: Client.fields.name,
  hourlyRate: HourlyRateInput,
});

const clientRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/clients/$clientId/"
);

const styles = stylex.create({
  form: {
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

  const viewableBilling = useWorkspaceAtomSuspense(getViewableBillingQuery);
  const canManageBilling = useWorkspacePermission("manageBilling");
  const editableBilling = canManageBilling ? viewableBilling : Option.none();

  const rateTarget = HourlyRateTarget.cases.Client.make({
    clientId: client.id,
  });

  const clientRate = Option.match(editableBilling, {
    onNone: () => null,
    onSome: ({ hourlyRates }) => ownHourlyRate(hourlyRates, rateTarget),
  });

  const update = usePushCommands();

  const clientArchive = useClientArchive();

  const defaultValues: typeof UpdateClientForm.Encoded = {
    name: client.name,
    hourlyRate: Schema.encodeSync(HourlyRateInput)(clientRate),
  };

  const form = useAppForm({
    formId: "update-client",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(UpdateClientForm),
    },
    onSubmit: async ({ value }) => {
      const decoded = await appRuntime.runPromise(
        Schema.decodeEffect(UpdateClientForm)(value)
      );

      const { hourlyRate, ...patch } = changedValues(
        { ...client, hourlyRate: clientRate },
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
    <AppPage>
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
      <AppPageContent width="wide">
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
          {...stylex.props(styles.form)}
        >
          <form.AppField
            name="name"
            children={(field) => (
              <field.Input
                label={{ children: "Name", xstyle: a11yStyles.visuallyHidden }}
                input={{ type: "text", size: "xl", variant: "ghost" }}
              />
            )}
          />
          <div {...stylex.props(styles.properties)}>
            {Option.match(editableBilling, {
              onNone: () => null,
              onSome: ({ settings, hourlyRates }) => (
                <form.AppField
                  name="hourlyRate"
                  children={(field) => (
                    <field.InputGroup
                      label={{ children: "Rate" }}
                      prefix={makeMoneyFormat(settings.currency).symbol}
                      suffix="per hour"
                      input={{
                        placeholder: Schema.encodeSync(HourlyRateInput)(
                          effectiveHourlyRate(hourlyRates, {
                            projectId: null,
                            clientId: null,
                          })
                        ),
                      }}
                    />
                  )}
                />
              ),
            })}
          </div>
          <form.AppForm>
            <form.SubmitButton variant="primary">
              Update client
            </form.SubmitButton>
          </form.AppForm>
        </Form>
      </AppPageContent>
    </AppPage>
  );
}
