import { ImportRpcs } from "@recount/protocol/rpc/import";
import { Effect } from "effect";

import { ImportQueries } from "#capabilities/import";
import { withWorkspaceExecution } from "#execution";

import { workspaceAction } from "./workspace-action.ts";

export const importRpcHandlersLayer = ImportRpcs.toLayer({
  "import/ApplyIntegrationImport": workspaceAction,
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
  "import/ApplyImport": workspaceAction,
});
