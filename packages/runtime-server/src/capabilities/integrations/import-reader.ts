import type { IntegrationProvider } from "@recount/domain/integrations";
import type { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { ApiKeyCredentials } from "./providers/api-key-credentials.ts";
import { IntegrationProviders } from "./providers/integration-providers.ts";
import type {
  ExternalClient,
  ExternalProject,
  ProviderCredentialsRejectedError,
} from "./providers/provider.ts";

export interface ExternalRecords {
  readonly provider: IntegrationProvider;
  readonly externalScopeId: ExternalScopeId;
  readonly clients: ReadonlyArray<ExternalClient>;
  readonly projects: ReadonlyArray<ExternalProject>;
}

interface ImportReaderShape {
  readonly readExternalRecords: (
    provider: IntegrationProvider,
    credentials: ApiKeyCredentials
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
        readExternalRecords: Effect.fn("ImportReader.readExternalRecords")(
          function* (provider, credentials) {
            const integrationProvider =
              integrationProviders.get(provider)(credentials);

            const records = yield* Effect.all(
              {
                externalScopeId: integrationProvider.getExternalScopeId,
                clients: integrationProvider.listClients,
                projects: integrationProvider.listProjects,
              },
              { concurrency: "unbounded" }
            );

            return { provider, ...records };
          }
        ),
      });
    })
  );
}
