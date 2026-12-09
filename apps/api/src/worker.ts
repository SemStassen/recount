import * as Cloudflare from "@alchemy.run/cloudflare";
import { applicationHyperdrive } from "@recount/deployment/database";
import {
  apiDomainForStage,
  filesDomainForStage,
  localFilesPath,
} from "@recount/deployment/domains";
import { workerPlacement } from "@recount/deployment/placement";
import { filesBucket } from "@recount/deployment/storage";
import { ApiWorker, WebWorker } from "@recount/deployment/workers";
import { FilesHosting, serverHttpLayer } from "@recount/runtime-server/http";
import * as Alchemy from "alchemy";
import * as Http from "alchemy/Http";
import { Config, Effect, Layer, Option } from "effect";
import { HttpMiddleware, HttpRouter, UrlParams } from "effect/http";

import { fileStorageR2Layer } from "./adapters/file-storage.r2.ts";
import { mailerViaWorkerLayer } from "./adapters/mailer.via-worker.ts";
import { rateLimitsCloudflareLayer } from "./adapters/rate-limits.cloudflare.ts";
import { applicationSecrets } from "./application-secrets.ts";

export default ApiWorker.make(
  Effect.gen(function* () {
    // Props also run during Worker initialization. This guard lets the bundler
    // remove deployment-only configuration and its dependencies from runtime code.
    if (globalThis.__ALCHEMY_RUNTIME__ === true) {
      return { main: import.meta.url };
    }

    const stack = yield* Alchemy.Stack;
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;
    const domain = apiDomainForStage(stack.stage);
    const filesDomain = filesDomainForStage(stack.stage);

    const tracesEndpoint = isLocalDev
      ? yield* Config.option(
          Config.NonEmptyString("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT")
        )
      : Option.none();

    return {
      main: import.meta.url,
      name: `client-api-${stack.stage}`,
      domain: domain === undefined ? null : { name: domain },
      workersDev: isLocalDev
        ? true
        : { enabled: false, previewsEnabled: false },
      compatibility: { date: "2026-10-09" },
      placement: workerPlacement,
      dev: { port: 8004, strictPort: true },
      env: {
        ...Option.match(tracesEndpoint, {
          onNone: () => ({}),
          onSome: (endpoint) => ({
            OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: endpoint,
            OTEL_SERVICE_NAME: "recount-api",
          }),
        }),
        WEB_APP_ORIGIN: Effect.gen(function* () {
          const webWorker = yield* WebWorker;

          // Return the Output to keep the reverse URL dependency late-bound.
          return webWorker.url.as<string>();
        }),
        ...(filesDomain !== undefined && {
          FILES_URL: `https://${filesDomain}`,
        }),
      },
    };
  }),
  Effect.gen(function* () {
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;

    const readApplicationSecrets = yield* applicationSecrets;
    const workerUrl = yield* Cloudflare.Worker.URL;

    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(
      applicationHyperdrive
    );

    const mailerLayer = yield* mailerViaWorkerLayer;

    const rateLimitsLayer = yield* rateLimitsCloudflareLayer;

    const files = yield* Cloudflare.R2.ReadBucket(filesBucket);

    const presignPutObject = yield* Cloudflare.R2.PresignPutObject(filesBucket);

    return {
      // Build inside each invocation so pools share the request's lifetime.
      fetch: HttpRouter.toHttpEffect(
        Layer.unwrap(
          Effect.gen(function* () {
            const { authSecret, encryptionKey } = yield* readApplicationSecrets;
            const runtimeContext = yield* Alchemy.RuntimeContext;

            const connectionString = yield* hyperdrive.connectionString;
            const url = yield* workerUrl;

            const webAppOrigin = yield* Config.String("WEB_APP_ORIGIN").pipe(
              Effect.orDie
            );

            const trustedOrigins = [webAppOrigin];

            if (isLocalDev) {
              trustedOrigins.push("http://localhost:3001");
            }

            const filesBinding = yield* files.raw;

            return serverHttpLayer({
              db: { connectionString },
              auth: {
                secret: authSecret,
                baseUrl: url,
                webAppOrigin,
                trustedOrigins,
              },
              encryption: {
                key: encryptionKey,
              },
              files: isLocalDev
                ? FilesHosting.cases.Local.make({ path: localFilesPath })
                : FilesHosting.cases.Domain.make({
                    url: yield* Config.String("FILES_URL").pipe(Effect.orDie),
                  }),
            }).pipe(
              Layer.provide(mailerLayer),
              Layer.provide(rateLimitsLayer),
              Layer.provide(
                fileStorageR2Layer(filesBinding, (request) =>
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
      Alchemy.Telemetry.layer(
        Layer.merge(
          Layer.succeed(UrlParams.CurrentRedactedNames, [/.*/u]),
          Layer.succeed(HttpMiddleware.SpanNameGenerator, (request) => {
            const [path] = request.url.split("?");

            return path === "/rpc" ? `${request.method} /rpc` : request.method;
          })
        )
      ),
    ])
  )
);
