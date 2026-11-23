import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as Output from "alchemy/Output";
import { Effect } from "effect";

import {
  localUploadsPath,
  uploadsDomainForStage,
  webDomainForStage,
} from "./domains.ts";
import { productionStage } from "./stage.ts";
import { ApiWorker } from "./workers.ts";

/**
 * Holds every uploaded file, for each stage. Keys are
 * `<workspace id>/<file id>`, so a Workspace's files share one prefix. File
 * IDs are random and never reused, so the uploads domain serves any key to
 * anyone who has its URL. The web app uploads with presigned `PUT` URLs.
 */
export const uploadsBucket = Cloudflare.R2.Bucket(
  "uploads",
  Effect.gen(function* () {
    const stack = yield* Alchemy.Stack;
    const domain = uploadsDomainForStage(stack.stage);
    const webDomain = webDomainForStage(stack.stage);

    return {
      domains: domain === undefined ? [] : [{ name: domain }],
      cors:
        webDomain === undefined
          ? []
          : [
              {
                allowedMethods: ["PUT"],
                allowedOrigins: [`https://${webDomain}`],
                allowedHeaders: ["content-type"],
              },
            ],
      // Only production files are worth keeping when a stage is destroyed.
      forceDestroy: stack.stage !== productionStage,
    } satisfies Cloudflare.R2.BucketProps;
  })
);

export const uploadsUrl = Effect.gen(function* () {
  const stack = yield* Alchemy.Stack;
  const domain = uploadsDomainForStage(stack.stage);

  if (domain !== undefined) {
    return Output.asOutput(`https://${domain}`);
  }

  const apiWorker = yield* ApiWorker;

  return apiWorker.url.pipe(Output.map((url) => `${url}${localUploadsPath}`));
});
