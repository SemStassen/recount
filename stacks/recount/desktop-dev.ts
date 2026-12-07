import { analyticsBuildEnv } from "@recount/app-ui/analytics-build-env";
import {
  localUploadsPath,
  uploadsDomainForStage,
} from "@recount/deployment/domains";
import { ClientApiWorker } from "@recount/deployment/workers";
import * as Alchemy from "alchemy";
import * as Command from "alchemy/Command";
import * as Output from "alchemy/Output";
import { Effect } from "effect";

const uploadsUrl = Effect.gen(function* () {
  const stack = yield* Alchemy.Stack;
  const domain = uploadsDomainForStage(stack.stage);

  if (domain !== undefined) {
    return Output.asOutput(`https://${domain}`);
  }

  const clientApiWorker = yield* ClientApiWorker;

  return clientApiWorker.url.pipe(
    Output.map((url) => `${url}${localUploadsPath}`)
  );
});

export const desktopDev = Effect.gen(function* () {
  const clientApiWorker = yield* ClientApiWorker;
  const analyticsEnv = yield* analyticsBuildEnv({ isRelease: false });

  return yield* Command.Dev("Desktop", {
    command: "vp run dev",
    cwd: "apps/desktop",
    env: {
      VITE_BACKEND_URL: clientApiWorker.url.as<string>(),
      VITE_UPLOADS_URL: yield* uploadsUrl,
      ...analyticsEnv,
    },
  });
});
