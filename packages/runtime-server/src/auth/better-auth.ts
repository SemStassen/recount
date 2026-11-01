import { Database, PgPool, sessionsTable } from "@recount/db";
import { EmailAddress, HttpUrlString } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { betterAuth } from "better-auth";
import { bearer, customSession, emailOTP } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { Layer, Context, Effect, Redacted, Schema } from "effect";

const HttpOrigin = HttpUrlString.check(
  Schema.makeFilter((value) => URL.parse(value)?.origin === value, {
    message: "Expected an HTTP(S) origin without a path or trailing slash",
  })
);

const BetterAuthOptions = Schema.Struct({
  secret: Schema.Redacted(Schema.NonEmptyString.check(Schema.isMinLength(32))),
  baseUrl: HttpUrlString,
  trustedOrigins: Schema.Array(HttpOrigin),
});

export type BetterAuthOptions = typeof BetterAuthOptions.Encoded;

export class BetterAuth extends Context.Service<BetterAuth>()(
  "@recount/runtime-server/BetterAuth",
  {
    make: Effect.fnUntraced(function* (options: BetterAuthOptions) {
      const config = yield* Schema.decodeEffect(BetterAuthOptions)(
        options
      ).pipe(Effect.orDie);

      const pgPool = yield* PgPool;
      const database = yield* Database;
      const mailer = yield* Mailer;

      const services = yield* Effect.context<Database | Mailer>();
      const runPromise = Effect.runPromiseWith(services);

      const betterAuthClient = betterAuth({
        appName: "Recount",
        secret: Redacted.value(config.secret),
        baseURL: config.baseUrl,
        database: pgPool,
        trustedOrigins: [...config.trustedOrigins],
        // The HTTP host limits requests. This per-request instance can't keep counts.
        rateLimit: { enabled: false },
        advanced: {
          database: {
            generateId: false,
            // Migrations own the schema. Request-scoped instances must not
            // start a background schema check on a short-lived pool.
            validateSchema: false,
          },
          cookiePrefix: "recount",
        },
        emailAndPassword: {
          enabled: false,
        },
        user: {
          modelName: "users",
          fields: {
            createdAt: "created_at",
            emailVerified: "email_verified",
            image: "image_url",
            name: "full_name",
            updatedAt: "updated_at",
          },
        },
        session: {
          modelName: "sessions",
          fields: {
            createdAt: "created_at",
            expiresAt: "expires_at",
            ipAddress: "ip_address",
            token: "session_token",
            updatedAt: "updated_at",
            userAgent: "user_agent",
            userId: "user_id",
          },
        },
        account: {
          modelName: "accounts",
          fields: {
            accessToken: "access_token",
            accessTokenExpiresAt: "access_token_expires_at",
            accountId: "account_id",
            createdAt: "created_at",
            idToken: "id_token",
            providerId: "provider_id",
            refreshToken: "refresh_token",
            refreshTokenExpiresAt: "refresh_token_expires_at",
            updatedAt: "updated_at",
            userId: "user_id",
          },
        },
        verification: {
          modelName: "verifications",
          fields: {
            expiresAt: "expires_at",
            createdAt: "created_at",
            updatedAt: "updated_at",
          },
        },
        plugins: [
          bearer({
            requireSignature: true,
          }),
          customSession(async ({ user, session }) => {
            const [storedSession] = await runPromise(
              database.drizzle
                .select({
                  lastActiveWorkspaceId: sessionsTable.lastActiveWorkspaceId,
                })
                .from(sessionsTable)
                .where(eq(sessionsTable.id, session.id))
                .limit(1)
            );

            return {
              user,
              session: {
                ...session,
                lastActiveWorkspaceId:
                  storedSession?.lastActiveWorkspaceId ?? null,
              },
            };
          }),
          emailOTP({
            disableSignUp: false,
            sendVerificationOnSignUp: true,
            // Sending a code again resends the valid one, so an earlier email still works.
            // Reuse needs a recoverable code; encryption keeps it unreadable in the database.
            resendStrategy: "reuse",
            storeOTP: "encrypted",
            sendVerificationOTP: async ({ email: plainEmail, otp, type }) => {
              await runPromise(
                Effect.gen(function* () {
                  const email = yield* EmailAddress.makeEffect(plainEmail);

                  switch (type) {
                    case "sign-in": {
                      return yield* mailer.sendSignInOtp({
                        email,
                        otp,
                      });
                    }

                    case "email-verification": {
                      return yield* mailer.sendEmailVerificationOtp({
                        email,
                        otp,
                      });
                    }

                    case "change-email": {
                      return yield* mailer.sendEmailVerificationOtp({
                        email,
                        otp,
                      });
                    }

                    case "forget-password": {
                      return yield* mailer.sendPasswordResetOtp({
                        email,
                        otp,
                      });
                    }

                    default: {
                      return yield* Effect.die(
                        new Error("Unsupported OTP type")
                      );
                    }
                  }
                })
              );
            },
          }),
        ],
      });

      return {
        use: Effect.fn("BetterAuth.use")(
          <A>(
            fn: (client: typeof betterAuthClient) => Promise<A>
          ): Effect.Effect<A> =>
            Effect.promise(async () => await fn(betterAuthClient))
        ),
      };
    }),
  }
) {
  static readonly layer = (options: BetterAuthOptions) =>
    Layer.effect(BetterAuth, BetterAuth.make(options));
}
