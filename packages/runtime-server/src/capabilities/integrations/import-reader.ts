import type { IntegrationProvider } from "@recount/domain/integrations";
import type { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { IntegrationProviders } from "./providers/integration-providers.ts";
import type { ProviderCredentials } from "./providers/provider-credentials.ts";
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
    source: ProviderCredentials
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
          function* (source) {
            const providerApi = integrationProviders.open(source);

            const records = yield* Effect.all(
              {
                externalScopeId: providerApi.getExternalScopeId,
                clients: providerApi.listClients,
                projects: providerApi.listProjects,
              },
              { concurrency: "unbounded" }
            );

            return { provider: source.provider, ...records };
          }
        ),
      });
    })
  );
}
