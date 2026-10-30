import {
  Client,
  ArchiveClientCommand,
  UnarchiveClientCommand,
  UpdateClientCommand,
} from "@recount/domain/client";
import { ClientId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { useToastManager } from "@recount/ui/toast";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Exit, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { getClientQuery } from "#atoms/clients.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
  AppPageHeaderEnd,
} from "#components/app-page.tsx";
import { deleteClientDialogHandle } from "#features/client/delete-client-dialog.tsx";
import { useCommitForm } from "#hooks/use-commit-form.ts";
import { usePushCommand } from "#hooks/use-push-command.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { appRuntime } from "#runtime/runtime.ts";

const ClientFields = Schema.Struct({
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
  const toastManager = useToastManager();

  const client = useWorkspaceAtomSuspense((workspaceId) =>
    getClientQuery(workspaceId, { id: clientId })
  );

  const pushCommand = usePushCommand();

  const handleArchiveClient = async () => {
    const exit = await pushCommand(
      ArchiveClientCommand.make({
        input: {
          id: client.id,
        },
      })
    );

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
    const exit = await pushCommand(
      UnarchiveClientCommand.make({
        input: {
          id: client.id,
        },
      })
    );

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

  const form = useCommitForm({
    formId: "update-client",
    schema: ClientFields,
    value: client,
    toCommand: (patch) =>
      UpdateClientCommand.make({ input: { id: client.id, patch } }),
    failureTitle: "Couldn't update client",
    failureMessages: clientFailureMessages,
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
        <div {...stylex.props(styles.fields)}>
          <form.AppField
            name="name"
            children={(field) => (
              <field.Input
                label={{ children: "Name", xstyle: a11yStyles.visuallyHidden }}
                input={{ type: "text", size: "xl", variant: "ghost" }}
              />
            )}
          />
        </div>
      </AppPageContent>
    </AppPage>
  );
}

const styles = stylex.create({
  fields: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
});
