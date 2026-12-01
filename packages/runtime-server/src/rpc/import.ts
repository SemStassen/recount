import {
  ImportServerOnlyCommandRpcs,
  ImportQueryRpcs,
} from "@recount/protocol/rpc/import";
import { Effect, Layer } from "effect";

import { ImportQueries } from "#capabilities/import";
import { withWorkspaceExecution } from "#execution";

import { workspaceServerOnlyCommandRpcHandler } from "./workspace-server-only-command-rpc-handler.ts";

export const importRpcHandlersLayer = Layer.merge(
  ImportQueryRpcs.toLayer({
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
  }),
  ImportServerOnlyCommandRpcs.toLayer({
    "import/ApplyIntegrationImport": workspaceServerOnlyCommandRpcHandler,
    "import/ApplyImport": workspaceServerOnlyCommandRpcHandler,
  })
);
