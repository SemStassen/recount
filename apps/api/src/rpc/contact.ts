import { ContactRpcs } from "@recount/protocol/rpc/v1";
import { ContactOperations } from "@recount/runtime-server/contact";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const ContactRpcHandlersLayer = ContactRpcs.toLayer({
  "v1/contact/send": withWorkspaceExecution(
    Effect.fn("Rpc.Contact.send")(function* (payload) {
      const contactOperations = yield* ContactOperations;

      yield* contactOperations.send(payload.message);
    })
  ),
});
