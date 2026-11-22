import { ClientRpcs } from "@recount/protocol/rpc";
import { ClientNotFoundError } from "@recount/protocol/rpc/errors";
import { ClientQueries } from "@recount/runtime-server/client";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const clientRpcHandlersLayer = ClientRpcs.toLayer({
  "client/get": Effect.fn("Rpc.Client.get")(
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
  "client/list": Effect.fn("Rpc.Client.list")(function* () {
    const clientQueries = yield* ClientQueries;

    return yield* clientQueries.list;
  }, withWorkspaceExecution),
});
