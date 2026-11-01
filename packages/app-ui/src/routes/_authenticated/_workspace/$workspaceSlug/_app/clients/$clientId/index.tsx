import {
  Client,
  ArchiveClientCommand,
  UnarchiveClientCommand,
  UpdateClientCommand,
} from "@recount/domain/client";
import { ClientId } from "@recount/kernel";
import { Form } from "@recount/ui/form";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { getClientQuery } from "#atoms/clients.ts";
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
import { EntityPageActions } from "#components/entity-page-actions.tsx";
import { deleteClientDialogHandle } from "#features/client/delete-client-dialog.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommand } from "#sync/use-push-command.ts";

const UpdateClientForm = Schema.Struct({
  name: Client.fields.name,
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
  "client/ClientNotFoundError": "This client no longer exists.",
};

function RouteComponent() {
  const { clientId } = Route.useParams();
  const exitToast = useExitToast();

  const client = useWorkspaceAtomSuspense((workspaceId) =>
    getClientQuery(workspaceId, { id: clientId })
  );

  const pushCommand = usePushCommand();

  const handleArchiveClient = async () => {
    exitToast(
      await pushCommand(
        ArchiveClientCommand.make({ input: { id: client.id } })
      ),
      {
        success: "Client archived",
        failure: "Couldn't archive client",
        messages: clientFailureMessages,
      }
    );
  };

  const handleUnarchiveClient = async () => {
    exitToast(
      await pushCommand(
        UnarchiveClientCommand.make({ input: { id: client.id } })
      ),
      {
        success: "Client unarchived",
        failure: "Couldn't unarchive client",
        messages: clientFailureMessages,
      }
    );
  };

  const defaultValues: typeof UpdateClientForm.Encoded = {
    name: client.name,
  };

  const form = useAppForm({
    formId: "update-client",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(UpdateClientForm),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(UpdateClientForm)(value)
      );

      const patch = changedValues(client, input);

      const exit = await pushCommand(
        UpdateClientCommand.make({
          input: {
            id: client.id,
            patch,
          },
        })
      );

      exitToast(exit, {
        success: "Client updated",
        failure: "Couldn't update client",
        messages: clientFailureMessages,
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
          <EntityPageActions
            isArchived={client.archivedAt !== null}
            onArchive={handleArchiveClient}
            onUnarchive={handleUnarchiveClient}
            onDelete={() => {
              deleteClientDialogHandle.openWithPayload(client.id);
            }}
          />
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
});
