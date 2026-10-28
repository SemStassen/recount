import { Client } from "@recount/domain/client";
import { ClientId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { useToastManager } from "@recount/ui/toast";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Exit, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import {
  archiveClientMutation,
  getClientQuery,
  unarchiveClientMutation,
  updateClientMutation,
} from "#atoms/clients.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { useAppForm } from "#components/app-form.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { HourlyRateInput } from "#features/billing/hourly-rate-input.ts";
import { deleteClientDialogHandle } from "#features/client/delete-client-dialog.tsx";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";

const updateClientSchema = Schema.Struct({
  name: Client.fields.name,
  hourlyRate: HourlyRateInput,
});

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/clients/$clientId/"
)({
  params: {
    parse: (params) =>
      Schema.decodeOption(Schema.Struct({ clientId: ClientId }))(params).pipe(
        Option.getOrThrowWith(() => notFound())
      ),
  },
  loader: async ({ context: { workspace }, params }) => {
    const client = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getClientQuery(workspace.id, { id: params.clientId })
      ).pipe(
        Effect.catchTag("rpc/v1/ClientNotFoundError", () =>
          Effect.succeed(null)
        )
      )
    );

    if (client === null) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router notFound is intentionally thrown. */
      throw notFound();
    }

    return { client };
  },
  component: RouteComponent,
});

const clientFailureMessages = {
  "rpc/v1/ClientNotFoundError": "This client no longer exists.",
};

function RouteComponent() {
  const { clientId } = Route.useParams();
  const { workspace } = Route.useRouteContext();
  const toastManager = useToastManager();

  const client = useWorkspaceAtomSuspense((workspaceId) =>
    getClientQuery(workspaceId, { id: clientId })
  );

  const updateClient = useWorkspaceAtomSet(updateClientMutation, {
    mode: "promiseExit",
  });

  const archiveClient = useWorkspaceAtomSet(archiveClientMutation, {
    mode: "promiseExit",
  });

  const unarchiveClient = useWorkspaceAtomSet(unarchiveClientMutation, {
    mode: "promiseExit",
  });

  const handleArchiveClient = async () => {
    const exit = await archiveClient({
      id: client.id,
    });

    Exit.match(exit, {
      onSuccess: () => {
        toastManager.add({
          type: "success",
          title: "Client archived",
        });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't archive client",
          description: failureMessage(cause, clientFailureMessages),
        });
      },
    });
  };

  const handleUnarchiveClient = async () => {
    const exit = await unarchiveClient({
      id: client.id,
    });

    Exit.match(exit, {
      onSuccess: () => {
        toastManager.add({
          type: "success",
          title: "Client unarchived",
        });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't unarchive client",
          description: failureMessage(cause, clientFailureMessages),
        });
      },
    });
  };

  const defaultValues: typeof updateClientSchema.Encoded = {
    name: client.name,
    hourlyRate: Schema.encodeSync(HourlyRateInput)(client.hourlyRate),
  };

  const form = useAppForm({
    formId: "update-client",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(updateClientSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(updateClientSchema)(value)
      );

      const patch = changedValues(client, input);

      const exit = await updateClient({
        id: client.id,
        patch,
      });

      Exit.match(exit, {
        onSuccess: () => {
          toastManager.add({
            type: "success",
            title: "Client updated",
          });
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't update client",
            description: failureMessage(cause, clientFailureMessages),
          });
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
          {client.archivedAt ? (
            <Button variant="ghost" onClick={handleUnarchiveClient}>
              <Icons.Unarchive />
              Unarchive
            </Button>
          ) : (
            <Button variant="ghost" onClick={handleArchiveClient}>
              <Icons.Archive />
              Archive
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
          <form.AppField
            name="hourlyRate"
            children={(field) => (
              <field.HourlyRate
                field={{ xstyle: styles.rateField }}
                label={{ children: "Rate" }}
                description={{
                  children: "Leave empty to use the workspace rate.",
                }}
                currency={workspace.currency}
                placeholder={Schema.encodeSync(HourlyRateInput)(
                  workspace.hourlyRate
                )}
              />
            )}
          />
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

const styles = stylex.create({
  form: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
  rateField: {
    maxWidth: 320,
  },
});
