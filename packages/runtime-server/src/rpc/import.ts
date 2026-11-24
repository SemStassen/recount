import { ImportRpcs } from "@recount/protocol/rpc/import";
import { Effect } from "effect";

import { ImportOperations, ImportQueries } from "#capabilities/import";
import { withWorkspaceExecution } from "#execution";

export const importRpcHandlersLayer = ImportRpcs.toLayer({
  "import/ApplyIntegrationImport": Effect.fn("Rpc.Import.applyIntegration")(
    function* (command) {
      const importOperations = yield* ImportOperations;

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
  "import/ApplyImport": Effect.fn("Rpc.Import.apply")(function* (command) {
    const importOperations = yield* ImportOperations;

    return yield* importOperations.apply(command);
  }, withWorkspaceExecution),
});
