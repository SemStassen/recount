import * as Command from "alchemy/Command";
import * as Output from "alchemy/Output";
import { Effect } from "effect";

import { ApiWorker } from "../api/deployment.ts";

export const desktopDev = Effect.gen(function* () {
  const apiWorker = yield* ApiWorker;

  return yield* Command.Dev("Desktop", {
    command: "vp run dev",
    cwd: "apps/desktop",
    env: {
      VITE_BACKEND_URL: apiWorker.url.as<string>(),
      VITE_UPLOADS_URL: apiWorker.url.pipe(
        Output.map((url) => `${url}/uploads`)
      ),
    },
  });
});
