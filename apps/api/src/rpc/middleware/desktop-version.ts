import {
  DesktopVersion,
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/v1";
import { Effect, Option, Schema } from "effect";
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
      const request = yield* HttpServerRequest.HttpServerRequest;

      const desktopVersion = Option.flatMap(
        Headers.get(request.headers, desktopVersionHeader),
        Schema.decodeOption(DesktopVersion)
      );

      // Numeric collation compares each digit run as a number, so 0.4.9 sorts below 0.4.10.
      if (
        Option.isSome(desktopVersion) &&
        desktopVersion.value.localeCompare(minimumDesktopVersion, "en", {
          numeric: true,
        }) < 0
      ) {
        return HttpServerResponse.empty({ status: outdatedDesktopStatus });
      }

      return yield* httpEffect;
    })
  );
