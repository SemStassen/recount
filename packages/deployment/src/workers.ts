import * as Cloudflare from "@alchemy.run/cloudflare";
import type { MailerShape } from "@recount/notifications-shared";
import * as Alchemy from "alchemy";
import * as Output from "alchemy/Output";
import { Effect } from "effect";

import { uploadsDomainForStage } from "./domains.ts";

// Each tag keeps its existing Alchemy resource ID, so renaming a class does not replace a deployed Worker.

export class ApiWorker extends Cloudflare.Worker<
  ApiWorker,
  Cloudflare.WorkerShape
>()("ClientApi") {}

export class WebWorker extends Cloudflare.Worker<
  WebWorker,
  Cloudflare.WorkerShape
>()("WebApp") {}

export class LandingWorker extends Cloudflare.Worker<
  LandingWorker,
  Cloudflare.WorkerShape
>()("Landing") {}

export class NotificationsWorker extends Cloudflare.Worker<
  NotificationsWorker,
  { [Method in keyof MailerShape]: MailerShape[Method] }
>()("Notifications") {}

/** A local bucket has no domain, so local development serves uploads from the API at this path. */
export const localUploadsPath = "/uploads";

export const uploadsUrl = Effect.gen(function* () {
  const stack = yield* Alchemy.Stack;
  const domain = uploadsDomainForStage(stack.stage);

  if (domain !== undefined) {
    return Output.asOutput(`https://${domain}`);
  }

  const apiWorker = yield* ApiWorker;

  return apiWorker.url.pipe(Output.map((url) => `${url}${localUploadsPath}`));
});
