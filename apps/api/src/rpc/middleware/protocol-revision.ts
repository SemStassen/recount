import {
  minimumProtocolRevision,
  protocolRevisionHeader,
  ProtocolRevision,
} from "@recount/protocol/rpc/v1";
import { ClientOutdatedError } from "@recount/protocol/rpc/v1/errors";
import { ProtocolRevisionRpcMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Layer, Option, Schema } from "effect";

const decodeRevision = Schema.decodeUnknownOption(
  Schema.FiniteFromString.pipe(Schema.decodeTo(ProtocolRevision))
);

export const protocolRevisionRpcMiddlewareLayer = Layer.succeed(
  ProtocolRevisionRpcMiddleware,
  ProtocolRevisionRpcMiddleware.of(
    Effect.fn("ProtocolRevisionRpcMiddleware.refuseOutdated")(function* (
      effect,
      { headers }
    ) {
      // A request without a readable revision comes from a build older than the header.
      const revision = decodeRevision(headers[protocolRevisionHeader]);

      if (Option.isNone(revision) || revision.value < minimumProtocolRevision) {
        return yield* new ClientOutdatedError({
          protocolRevision: revision,
          minimumProtocolRevision,
        });
      }

      return yield* effect;
    })
  )
);
