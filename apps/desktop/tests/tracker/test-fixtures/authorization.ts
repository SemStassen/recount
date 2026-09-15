import type { ScreenObservationAuthorization } from "@recount/interface/platform";
import { Effect, Layer } from "effect";

import { TrackerAuthorization } from "../../../src/tracker/authorization.ts";

export const verifiedAuthorization: ScreenObservationAuthorization = {
  state: "authorized",
  userId: "user-1",
  expiresAt: "2099-01-01T00:00:00Z",
};

export const testAuthorization = (
  initial?: ScreenObservationAuthorization,
  verify?: (
    credential: string
  ) => Effect.Effect<ScreenObservationAuthorization, unknown>
) =>
  Layer.succeed(TrackerAuthorization, {
    load: Effect.succeed(
      initial?.state === "authorized" ? "test-credential" : null
    ),
    save: () => Effect.void,
    verify: verify ?? (() => Effect.succeed(initial ?? verifiedAuthorization)),
  });
