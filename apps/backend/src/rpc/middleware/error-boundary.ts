import { RpcErrorBoundaryMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Layer } from "effect";
import { HttpApiError } from "effect/http-api";

/** Prevents defect details crossing the RPC boundary. */
export const ErrorBoundaryRpcMiddlewareLayer = Layer.succeed(
  RpcErrorBoundaryMiddleware,
  RpcErrorBoundaryMiddleware.of((effect) =>
    effect.pipe(
      Effect.catchDefect(() =>
        Effect.fail(new HttpApiError.InternalServerError())
      )
    )
  )
);
