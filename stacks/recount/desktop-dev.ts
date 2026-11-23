import { analyticsBuildEnv } from "@recount/app-ui/analytics-build-env";
import { uploadsUrl } from "@recount/deployment/storage";
import { ApiWorker } from "@recount/deployment/workers";
import * as Command from "alchemy/Command";
import { Effect } from "effect";

export const desktopDev = Effect.gen(function* () {
  const apiWorker = yield* ApiWorker;
  const analyticsEnv = yield* analyticsBuildEnv({ isRelease: false });

  return yield* Command.Dev("Desktop", {
    command: "vp run dev",
    cwd: "apps/desktop",
    env: {
      VITE_BACKEND_URL: apiWorker.url.as<string>(),
      VITE_UPLOADS_URL: yield* uploadsUrl,
      ...analyticsEnv,
    },
  });
});
