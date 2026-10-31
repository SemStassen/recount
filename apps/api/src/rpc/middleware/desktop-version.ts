import { DesktopVersion, desktopVersionHeader } from "@recount/protocol/rpc/v1";
import { ClientOutdatedError } from "@recount/protocol/rpc/v1/errors";
import { DesktopVersionRpcMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Layer, Option, Schema } from "effect";

const decodeVersion = Schema.decodeUnknownOption(DesktopVersion);

// Numeric collation compares each digit run as a number, so 0.4.9 sorts below 0.4.10.
const isBelow = (version: DesktopVersion, minimum: DesktopVersion) =>
  version.localeCompare(minimum, "en", { numeric: true }) < 0;

/** A request without a readable desktop version comes from a browser, which is always current. */
export const desktopVersionRpcMiddlewareLayer = (
  minimumDesktopVersion: Option.Option<DesktopVersion>
) =>
  Layer.succeed(
    DesktopVersionRpcMiddleware,
    DesktopVersionRpcMiddleware.of(
      Effect.fn("DesktopVersionRpcMiddleware.refuseOutdated")(function* (
        effect,
        { headers }
      ) {
        const desktopVersion = decodeVersion(headers[desktopVersionHeader]);

        if (
          Option.isSome(desktopVersion) &&
          Option.isSome(minimumDesktopVersion) &&
          isBelow(desktopVersion.value, minimumDesktopVersion.value)
        ) {
          return yield* new ClientOutdatedError({
            desktopVersion: desktopVersion.value,
            minimumDesktopVersion: minimumDesktopVersion.value,
          });
        }

        return yield* effect;
      })
    )
  );
