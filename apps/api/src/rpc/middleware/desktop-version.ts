import {
  DesktopVersion,
  desktopVersionHeader,
  desktopVersionOrder,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/v1";
import { Effect, Option, Order, Schema } from "effect";
import {
  Headers,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

/**
 * Refuses a desktop build below the minimum before the RPC server decodes the request, so a
 * Command that the server no longer knows still gets this answer. A request without a readable
 * desktop version comes from a browser, which is always current.
 */
export const desktopVersionMiddleware = (
  minimumDesktopVersion: DesktopVersion
) =>
  HttpRouter.middleware((httpEffect) =>
    Effect.gen(function* () {
      const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

      const desktopVersion = Option.flatMap(
        Headers.get(httpServerRequest.headers, desktopVersionHeader),
        Schema.decodeOption(DesktopVersion)
      );

      if (
        Option.isSome(desktopVersion) &&
        Order.isLessThan(desktopVersionOrder)(
          desktopVersion.value,
          minimumDesktopVersion
        )
      ) {
        return HttpServerResponse.empty({ status: outdatedDesktopStatus });
      }

      return yield* httpEffect;
    })
  );
