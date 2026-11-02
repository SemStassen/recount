import * as NodeSocketServer from "@effect/platform-node/NodeSocketServer";
import { Effect, Predicate, Schema } from "effect";

class FindAvailablePortError extends Schema.TaggedError<FindAvailablePortError>()(
  "FindAvailablePortError",
  { cause: Schema.Unknown }
) {}

/** Finds a free TCP port on the host. It releases the port before it returns. */
export const findAvailablePort = (
  host: string
): Effect.Effect<number, FindAvailablePortError> =>
  Effect.scoped(
    Effect.gen(function* () {
      const server = yield* NodeSocketServer.make({ host, port: 0 });

      if (Predicate.isTagged("UnixPathAddress")(server.address)) {
        return yield* FindAvailablePortError.make({
          cause: "Could not find an available TCP port.",
        });
      }

      return server.address.port;
    })
  ).pipe(
    Effect.catchTag("SocketServerError", (e) =>
      Effect.fail(FindAvailablePortError.make({ cause: e }))
    )
  );
