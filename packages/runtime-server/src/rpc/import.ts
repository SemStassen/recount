import {
  ApplyImportCommand,
  ApplyIntegrationImportCommand,
} from "@recount/domain/import";
import { ImportRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { ImportOperations, ImportQueries } from "#capabilities/import";
import { withWorkspaceExecution } from "#execution";

export const importRpcHandlersLayer = ImportRpcs.toLayer({
  "import/apply-integration": Effect.fn("Rpc.Import.applyIntegration")(
    function* (payload) {
      const importOperations = yield* ImportOperations;

      const command = ApplyIntegrationImportCommand.make({
        input: payload,
      });

      return yield* importOperations.applyIntegration(command);
    },
    withWorkspaceExecution
  ),
  "import/list-external-scopes": Effect.fn("Rpc.Import.listExternalScopes")(
    function* (payload) {
      const importQueries = yield* ImportQueries;

      return yield* importQueries.listExternalScopes(payload.credentials);
    },
    withWorkspaceExecution
  ),
  "import/preview": Effect.fn("Rpc.Import.preview")(function* (payload) {
    const importQueries = yield* ImportQueries;

    return yield* importQueries.preview(payload.credentials);
  }, withWorkspaceExecution),
  "import/apply": Effect.fn("Rpc.Import.apply")(function* (payload) {
    const importOperations = yield* ImportOperations;

    const command = ApplyImportCommand.make({ input: payload });

    return yield* importOperations.apply(command);
  }, withWorkspaceExecution),
});
