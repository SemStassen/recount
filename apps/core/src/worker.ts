import * as Cloudflare from "@alchemy.run/cloudflare";
import { applicationHyperdrive } from "@recount/deployment/database";
import {
  localDesktopOrigin,
  localUploadsPath,
  uploadsDomainForStage,
} from "@recount/deployment/domains";
import { workerPlacement } from "@recount/deployment/placement";
import { uploadsBucket } from "@recount/deployment/storage";
import {
  ClientApiWorker,
  CoreWorker,
  McpWorker,
  WebWorker,
} from "@recount/deployment/workers";
import { coreHttpLayer, UploadsHosting } from "@recount/runtime-server/http";
import * as Alchemy from "alchemy";
import * as Http from "alchemy/Http";
import { Config, Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";

import { fileStorageR2Layer } from "./adapters/file-storage.r2.ts";
import { mailerViaWorkerLayer } from "./adapters/mailer.via-worker.ts";
import { rateLimitsCloudflareLayer } from "./adapters/rate-limits.cloudflare.ts";
import { applicationSecrets } from "./application-secrets.ts";

export default CoreWorker.make(
  Effect.gen(function* () {
    // Props also run during Worker initialization. This guard lets the bundler
    // remove deployment-only configuration and its dependencies from runtime code.
    if (globalThis.__ALCHEMY_RUNTIME__ === true) {
      return { main: import.meta.url };
    }

    const stack = yield* Alchemy.Stack;
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;
    const uploadsDomain = uploadsDomainForStage(stack.stage);

    return {
      main: import.meta.url,
      name: `core-${stack.stage}`,
      // Only service bindings reach the core. Locally, presigned uploads go to the URL of the Worker that holds the bucket.
      domain: null,
      workersDev: isLocalDev
        ? true
        : { enabled: false, previewsEnabled: false },
      compatibility: { date: "2026-10-09" },
      placement: workerPlacement,
      dev: { port: 8006, strictPort: true },
      env: {
        CLIENT_API_ORIGIN: Effect.gen(function* () {
          const clientApiWorker = yield* ClientApiWorker;

          // Return the Output to keep the reverse URL dependency late-bound.
          return clientApiWorker.url.as<string>();
        }),
        WEB_APP_ORIGIN: Effect.gen(function* () {
          const webWorker = yield* WebWorker;

          return webWorker.url.as<string>();
        }),
        MCP_ORIGIN: Effect.gen(function* () {
          const mcpWorker = yield* McpWorker;

          return mcpWorker.url.as<string>();
        }),
        ...(uploadsDomain !== undefined && {
          UPLOADS_URL: `https://${uploadsDomain}`,
        }),
      },
    };
  }),
  Effect.gen(function* () {
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;

    const readApplicationSecrets = yield* applicationSecrets;

    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(
      applicationHyperdrive
    );

    const mailerLayer = yield* mailerViaWorkerLayer;

    const rateLimitsLayer = yield* rateLimitsCloudflareLayer;

    const uploads = yield* Cloudflare.R2.ReadBucket(uploadsBucket);

    const presignPutObject =
      yield* Cloudflare.R2.PresignPutObject(uploadsBucket);

    return {
      // Build inside each invocation so pools share the request's lifetime.
      fetch: HttpRouter.toHttpEffect(
        Layer.unwrap(
          Effect.gen(function* () {
            const { authSecret, encryptionKey } = yield* readApplicationSecrets;
            const runtimeContext = yield* Alchemy.RuntimeContext;

            const connectionString = yield* hyperdrive.connectionString;

            const clientApiOrigin = yield* Config.String(
              "CLIENT_API_ORIGIN"
            ).pipe(Effect.orDie);

            const webAppOrigin = yield* Config.String("WEB_APP_ORIGIN").pipe(
              Effect.orDie
            );

            const mcpOrigin = yield* Config.String("MCP_ORIGIN").pipe(
              Effect.orDie
            );

            const trustedOrigins = [webAppOrigin];

            if (isLocalDev) {
              trustedOrigins.push(localDesktopOrigin);
            }

            const uploadsBinding = yield* uploads.raw;

            return coreHttpLayer({
              db: { connectionString },
              auth: {
                secret: authSecret,
                baseUrl: clientApiOrigin,
                webAppOrigin,
                trustedOrigins,
                mcpOrigin,
              },
              encryption: {
                key: encryptionKey,
              },
              uploads: isLocalDev
                ? UploadsHosting.cases.Local.make({ path: localUploadsPath })
                : UploadsHosting.cases.Domain.make({
                    url: yield* Config.String("UPLOADS_URL").pipe(Effect.orDie),
                  }),
            }).pipe(
              Layer.provide(mailerLayer),
              Layer.provide(rateLimitsLayer),
              Layer.provide(
                fileStorageR2Layer(uploadsBinding, (request) =>
                  presignPutObject(request).pipe(
                    Effect.provideService(
                      Alchemy.RuntimeContext,
                      runtimeContext
                    )
                  )
                )
              ),
              Layer.provide(Http.Platform)
            );
          })
        )
      ).pipe(Effect.flatten),
    };
  }).pipe(
    Effect.provide([
      Cloudflare.Hyperdrive.ConnectBinding,
      Cloudflare.R2.ReadBucketBinding,
      Cloudflare.R2.PresignPutObjectToken,
    ])
  )
);
