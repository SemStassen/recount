import type { IntegrationProvider } from "@recount/domain/integrations";
import { Context, Effect, Layer } from "effect";

import type { ApiKeyCredentials } from "./providers/api-key-credentials.ts";
import { IntegrationProviders } from "./providers/integration-providers.ts";
import type {
  ProviderCredentialsRejectedError,
  ProviderRecords,
} from "./providers/provider.ts";

export interface ExternalRecords extends ProviderRecords {
  readonly provider: IntegrationProvider;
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

            const records = yield* integrationProvider.readExternalRecords;

            return { provider, ...records };
          }
        ),
      });
    })
  );
}
