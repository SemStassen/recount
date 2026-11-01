import {
  DesktopVersion,
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/v1";
import { Effect, Option, Order, Schema } from "effect";
import {
  Headers,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

/** Orders versions by their numbers, so 0.4.9 comes before 0.4.10. */
const desktopVersionOrder = Order.mapInput(
  Order.Tuple([Order.Number, Order.Number, Order.Number]),
  (version: DesktopVersion) => {
    const [major, , minor, , patch] = Schema.decodeUnknownSync(
      Schema.TemplateLiteralParser([
        Schema.Int,
        ".",
        Schema.Int,
        ".",
        Schema.Int,
      ])
    )(version);

    return [major, minor, patch] as const;
  }
);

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
