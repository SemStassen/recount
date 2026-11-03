import type { IntegrationProvider } from "@recount/domain/integrations";
import type { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { IntegrationProviders } from "./providers/integration-providers.ts";
import type { ProviderCredentials } from "./providers/provider-credentials.ts";
import type {
  ExternalClient,
  ExternalProject,
  ExternalWorkspace,
  ProviderCredentialsRejectedError,
} from "./providers/provider.ts";

export interface ExternalRecords {
  readonly provider: IntegrationProvider;
  readonly externalScopeId: ExternalScopeId;
  readonly clients: ReadonlyArray<ExternalClient>;
  readonly projects: ReadonlyArray<ExternalProject>;
}

interface ImportReaderShape {
  readonly listWorkspaces: (
    credentials: ProviderCredentials
  ) => Effect.Effect<
    ReadonlyArray<ExternalWorkspace>,
    ProviderCredentialsRejectedError
  >;
  /** Reads one workspace that the credentials reach. A workspace they don't reach is a defect. */
  readonly readExternalRecords: (
    credentials: ProviderCredentials,
    externalScopeId: ExternalScopeId
  ) => Effect.Effect<ExternalRecords, ProviderCredentialsRejectedError>;
}

export class ImportReader extends Context.Service<
  ImportReader,
  ImportReaderShape
>()("@recount/runtime-server/integrations/ImportReader") {
  static readonly layer = Layer.effect(
    ImportReader,
    Effect.gen(function* () {
      const integrationProviders = yield* IntegrationProviders;

      return ImportReader.of({
        listWorkspaces: Effect.fn("ImportReader.listWorkspaces")(function* (
          credentials
        ) {
          const providerApi = yield* integrationProviders.open(credentials);

          return yield* providerApi.listWorkspaces;
        }, Effect.scoped),
        readExternalRecords: Effect.fn("ImportReader.readExternalRecords")(
          function* (credentials, externalScopeId) {
            const providerApi = yield* integrationProviders.open(credentials);

            const workspaces = yield* providerApi.listWorkspaces;

            if (
              !workspaces.some(
                (workspace) => workspace.externalScopeId === externalScopeId
              )
            ) {
              return yield* Effect.die(
                new Error(
                  `The ${credentials.provider} credentials don't reach workspace ${externalScopeId}.`
                )
              );
            }

            const records = yield* Effect.all(
              {
                clients: providerApi.listClients(externalScopeId),
                projects: providerApi.listProjects(externalScopeId),
              },
              { concurrency: "unbounded" }
            );

            return {
              provider: credentials.provider,
              externalScopeId,
              ...records,
            };
          },
          Effect.scoped
        ),
      });
    })
  );
}
