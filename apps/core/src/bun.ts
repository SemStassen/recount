/**
 * A Bun host of the core. It proves that the core runs off Cloudflare. It is not a production host:
 * - It logs each sign-in code.
 * - It serves every route of the core, also the `mcp` door at `/rpc/mcp`, with no path allowlist and no rate limit.
 * It refuses to start unless `RECOUNT_NON_PRODUCTION_HOST` is `1`.
 */
import * as BunHttpServer from "@effect/platform-bun/BunHttpServer";
import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import { localUploadsPath } from "@recount/deployment/domains";
import { Mailer } from "@recount/notifications-shared";
import { coreHttpLayer, UploadsHosting } from "@recount/runtime-server/http";
import { FileStorage, RateLimits } from "@recount/runtime-server/ports";
import { Config, Effect, Layer, Logger } from "effect";
import { HttpRouter } from "effect/http";

// The log keeps only the kind of mail and IDs, and the sign-in code that the process test reads.
const mailerLogLayer = Layer.succeed(
  Mailer,
  Mailer.of({
    sendSignInOtp: ({ otp }) =>
      Effect.logInfo("Mail", { kind: "sign-in-otp", otp }),
    sendEmailVerificationOtp: () =>
      Effect.logInfo("Mail", { kind: "email-verification-otp" }),
    sendPasswordResetOtp: () =>
      Effect.logInfo("Mail", { kind: "password-reset-otp" }),
    sendWorkspaceInvitation: ({ workspace, invitationId }) =>
      Effect.logInfo("Mail", {
        kind: "workspace-invitation",
        workspaceId: workspace.id,
        invitationId,
      }),
    sendWorkspaceMemberSuspended: ({ workspace }) =>
      Effect.logInfo("Mail", {
        kind: "workspace-member-suspended",
        workspaceId: workspace.id,
      }),
    sendSupportMessage: ({ sender, workspaceId }) =>
      Effect.logInfo("Mail", {
        kind: "support-message",
        senderId: sender.id,
        workspaceId,
      }),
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
    const nonProductionOptIn = yield* Config.String(
      "RECOUNT_NON_PRODUCTION_HOST"
    ).pipe(Config.withDefault(""));

    if (nonProductionOptIn !== "1") {
      return yield* Effect.die(
        new Error(
          "The Bun host of the core is not a production host. Set RECOUNT_NON_PRODUCTION_HOST=1 to start it."
        )
      );
    }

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
