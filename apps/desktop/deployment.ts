import * as Alchemy from "alchemy";
import * as Command from "alchemy/Command";
import { Config, Effect } from "effect";

import { ApiWorker } from "../api/deployment.ts";

// Desktop starts only on request. Web-only work and hosts without a display can then run the local stack.
export const DesktopDev = Effect.gen(function* () {
  const isLocalDev = yield* Alchemy.ALCHEMY_DEV;

  const withDesktop = yield* Config.Boolean("RECOUNT_DESKTOP").pipe(
    Config.withDefault(false)
  );

  if (!isLocalDev || !withDesktop) {
    return;
  }

  const apiWorker = yield* ApiWorker;

  yield* Command.Dev("Desktop", {
    command: "vp run dev",
    cwd: "apps/desktop",
    env: { VITE_BACKEND_URL: apiWorker.url.as<string>() },
  });
}).pipe(Effect.orDie);
