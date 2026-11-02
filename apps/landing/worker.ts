import type * as Cloudflare from "@alchemy.run/cloudflare";
import { landingDomainForStage } from "@recount/deployment/domains";
import * as Alchemy from "alchemy";
import { Effect } from "effect";

import { WebWorker } from "../web/deployment.ts";
import { LandingWorker } from "./deployment.ts";

export default LandingWorker.make(
  Effect.gen(function* () {
    const stack = yield* Alchemy.Stack;
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;
    const webWorker = yield* WebWorker;
    const domain = landingDomainForStage(stack.stage);

    return {
      name: `landing-${stack.stage}`,
      vite: { rootDir: "apps/landing" },
      dev: { port: 1339, strictPort: true },
      domain: domain === undefined ? null : { name: domain },
      workersDev: isLocalDev
        ? true
        : { enabled: false, previewsEnabled: false },
      env: {
        VITE_WEB_APP_URL: webWorker.url.as<string>(),
      },
    } satisfies Cloudflare.WorkerProps;
  }).pipe(Effect.orDie),
  Effect.succeed({})
);
