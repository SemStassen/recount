import { Effect } from "effect";

import { trackerDataDirectory } from "./paths.ts";
import { makeTrackerConnection } from "./transport.ts";

const connection = makeTrackerConnection(trackerDataDirectory());

try {
  await Effect.runPromise(
    connection
      .call({ method: "shutdown", payload: {} })
      .pipe(
        Effect.tap(() => Effect.logInfo("[tracker] complete stop requested."))
      )
  );
} catch (error) {
  console.error("Could not stop the Recount tracker.", error);
  process.exitCode = 1;
}
