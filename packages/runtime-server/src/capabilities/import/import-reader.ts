import type { IntegrationProvider } from "@recount/domain/connector";
import type { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { Connectors } from "#capabilities/connector";
import type {
  ExternalClient,
  ExternalProject,
  ProviderCredentials,
  ProviderCredentialsRejectedError,
} from "#capabilities/connector";

export interface ExternalRecords {
  readonly provider: IntegrationProvider;
  readonly externalScopeId: ExternalScopeId;
  readonly clients: ReadonlyArray<ExternalClient>;
  readonly projects: ReadonlyArray<ExternalProject>;
}

interface ImportReaderShape {
  readonly readExternalRecords: (
    credentials: ProviderCredentials
  ) => Effect.Effect<ExternalRecords, ProviderCredentialsRejectedError>;
}

export class ImportReader extends Context.Service<
  ImportReader,
  ImportReaderShape
>()("@recount/runtime-server/import/ImportReader") {
  static readonly layer = Layer.effect(
    ImportReader,
    Effect.gen(function* () {
      const connectors = yield* Connectors;

      return ImportReader.of({
        readExternalRecords: Effect.fn("ImportReader.readExternalRecords")(
          function* (credentials) {
            const connectorApi = yield* connectors.open(credentials);

            const records = yield* Effect.all(
              {
                externalScopeId: connectorApi.getExternalScopeId,
                clients: connectorApi.listClients,
                projects: connectorApi.listProjects,
              },
              { concurrency: "unbounded" }
            );

            return { provider: credentials.provider, ...records };
          },
          Effect.scoped
        ),
      });
    })
  );
}
