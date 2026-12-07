import * as BunHttpServer from "@effect/platform-bun/BunHttpServer";
import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import { localUploadsPath } from "@recount/deployment/domains";
import { Mailer } from "@recount/notifications-shared";
import { coreHttpLayer, UploadsHosting } from "@recount/runtime-server/http";
import { FileStorage, RateLimits } from "@recount/runtime-server/ports";
import { Config, Effect, Layer, Logger } from "effect";
import { HttpRouter } from "effect/http";

const mailerLogLayer = Layer.succeed(
  Mailer,
  Mailer.of({
    sendSignInOtp: (params) =>
      Effect.logInfo("Mail", { kind: "sign-in-otp", ...params }),
    sendEmailVerificationOtp: (params) =>
      Effect.logInfo("Mail", { kind: "email-verification-otp", ...params }),
    sendPasswordResetOtp: (params) =>
      Effect.logInfo("Mail", { kind: "password-reset-otp", ...params }),
    sendWorkspaceInvitation: (params) =>
      Effect.logInfo("Mail", { kind: "workspace-invitation", ...params }),
    sendWorkspaceMemberSuspended: (params) =>
      Effect.logInfo("Mail", { kind: "workspace-member-suspended", ...params }),
    sendSupportMessage: (params) =>
      Effect.logInfo("Mail", { kind: "support-message", ...params }),
  })
);

const refuseFileStorage = () =>
  Effect.die(new Error("The Bun host has no file storage."));

const fileStorageRefusedLayer = Layer.succeed(
  FileStorage,
  FileStorage.of({
    createSignedUploadUrl: refuseFileStorage,
    get: refuseFileStorage,
  })
);

const rateLimitsAllowLayer = Layer.succeed(
  RateLimits,
  RateLimits.of({ allows: () => Effect.succeed(true) })
);

const bunCoreLayer = Layer.unwrap(
  Effect.gen(function* () {
    const config = yield* Config.all({
      host: Config.String("HOST"),
      port: Config.Int("PORT"),
      databaseUrl: Config.Redacted("DATABASE_URL"),
      authSecret: Config.Redacted("BETTER_AUTH_SECRET"),
      encryptionKey: Config.Redacted("ENCRYPTION_KEY"),
      clientApiOrigin: Config.String("CLIENT_API_ORIGIN"),
      webAppOrigin: Config.String("WEB_APP_ORIGIN"),
      mcpOrigin: Config.String("MCP_ORIGIN"),
    });

    return HttpRouter.serve(
      coreHttpLayer({
        db: { connectionString: config.databaseUrl },
        auth: {
          secret: config.authSecret,
          baseUrl: config.clientApiOrigin,
          webAppOrigin: config.webAppOrigin,
          trustedOrigins: [config.webAppOrigin],
          mcpOrigin: config.mcpOrigin,
        },
        encryption: { key: config.encryptionKey },
        uploads: UploadsHosting.cases.Local.make({ path: localUploadsPath }),
      }).pipe(
        Layer.provide(
          Layer.mergeAll(
            mailerLogLayer,
            fileStorageRefusedLayer,
            rateLimitsAllowLayer
          )
        )
      )
    ).pipe(
      Layer.provide(
        BunHttpServer.layer({ hostname: config.host, port: config.port })
      )
    );
  })
);

BunRuntime.runMain(
  Layer.launch(bunCoreLayer).pipe(
    Effect.provide(Logger.layer([Logger.consoleJson]))
  )
);
