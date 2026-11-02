import { ClientRpcs } from "@recount/protocol/rpc/v1";
import { ClientNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { ClientQueries } from "@recount/runtime-server/client";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const clientRpcHandlersLayer = ClientRpcs.toLayer({
  "v1/client/get": Effect.fn("Rpc.Client.get")(
    function* (payload) {
      const clientQueries = yield* ClientQueries;

      return yield* clientQueries.getById(payload.id);
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "client/ClientNotFoundError": () =>
        Effect.fail(new ClientNotFoundError()),
    })
  ),
  "v1/client/list": Effect.fn("Rpc.Client.list")(function* () {
    const clientQueries = yield* ClientQueries;

    return yield* clientQueries.list;
  }, withWorkspaceExecution),
});
