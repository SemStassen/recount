import { SemVersionFromString, semVersionOrder } from "@recount/kernel";
import type { SemVersion } from "@recount/kernel";
import {
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/desktop-version";
import { Effect, Option, Order, Schema } from "effect";
import {
  Headers,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

/**
 * Refuses a desktop build below the minimum before the RPC server decodes the request, so a
 * Command that the server no longer knows still gets this answer. A request without the header
 * comes from a browser, which is always current.
 */
export const desktopVersionMiddleware = (minimumDesktopVersion: SemVersion) =>
  HttpRouter.middleware((httpEffect) =>
    Effect.gen(function* () {
      const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

      const isOutdated = Option.match(
        Headers.get(httpServerRequest.headers, desktopVersionHeader),
        {
          onNone: () => false,
          onSome: (header) =>
            Option.match(Schema.decodeOption(SemVersionFromString)(header), {
              onNone: () => true,
              onSome: (desktopVersion) =>
                Order.isLessThan(semVersionOrder)(
                  desktopVersion,
                  minimumDesktopVersion
                ),
            }),
        }
      );

      if (isOutdated) {
        return HttpServerResponse.empty({ status: outdatedDesktopStatus });
      }

      return yield* httpEffect;
    })
  );
