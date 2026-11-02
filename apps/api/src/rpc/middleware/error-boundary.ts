import { RpcErrorBoundaryMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Layer } from "effect";
import { HttpApiError } from "effect/http-api";

/** Stops defect details from crossing the RPC boundary. */
export const errorBoundaryRpcMiddlewareLayer = Layer.succeed(
  RpcErrorBoundaryMiddleware,
  RpcErrorBoundaryMiddleware.of((effect) =>
    effect.pipe(
      Effect.catchDefect((defect) =>
        Effect.gen(function* () {
          yield* Effect.logError("RPC request failed", defect);

          return yield* HttpApiError.InternalServerError.make();
        })
      )
    )
  )
);
