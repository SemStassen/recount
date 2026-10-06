import { Database, PgPool, sessionsTable } from "@recount/db";
import { Email, HttpUrlString } from "@recount/kernel";
import { Mailer } from "@recount/notifications";
import { betterAuth } from "better-auth";
import { bearer, customSession, emailOTP } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { Layer, Schema, Context, Config, Effect } from "effect";

export class BetterAuthError extends Schema.TaggedError<BetterAuthError>()(
  "auth/BetterAuthError",
  {
    cause: Schema.Unknown,
  }
) {}

export class BetterAuth extends Context.Service<BetterAuth>()(
  "@recount/auth/BetterAuth",
  {
    make: Effect.gen(function* () {
      const config = yield* Config.all({
        secret: Config.string("BETTER_AUTH_SECRET"),
        url: Config.schema(HttpUrlString, "BETTER_AUTH_URL"),
      });

      const pool = yield* PgPool;
      const database = yield* Database;
      const mailer = yield* Mailer;

      const services = yield* Effect.context<Database | Mailer>();
      const runPromise = Effect.runPromiseWith(services);

      const betterAuthClient = betterAuth({
        appName: "Recount",
        secret: config.secret,
        baseURL: config.url,
        database: pool,
        trustedOrigins: ["http://localhost:3000", "http://localhost:3001"],
        advanced: {
          database: {
            generateId: false,
          },
          // crossSubDomainCookies: {
          //   enabled: true,
          // },
          cookiePrefix: "recount",
        },
        emailAndPassword: {
          enabled: true,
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
          storeSessionInDatabase: false,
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
              Effect.gen(function* () {
                return yield* database.drizzle
                  .select({
                    lastActiveWorkspaceId: sessionsTable.lastActiveWorkspaceId,
                  })
                  .from(sessionsTable)
                  .where(eq(sessionsTable.id, session.id))
                  .limit(1);
              })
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
            sendVerificationOTP: async ({ email: plainEmail, otp, type }) => {
              await runPromise(
                Effect.gen(function* () {
                  const email = yield* Email.makeEffect(plainEmail);

                  switch (type) {
                    case "sign-in": {
                      return yield* mailer.sendSignInOtp({ email, otp });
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
                      return yield* new BetterAuthError({
                        cause: `Unsupported OTP type`,
                      });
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
          ): Effect.Effect<A, BetterAuthError> =>
            Effect.tryPromise({
              try: async () => await fn(betterAuthClient),
              catch: (cause) => new BetterAuthError({ cause }),
            })
        ),
      };
    }),
  }
) {
  static readonly layer = Layer.effect(BetterAuth, BetterAuth.make);
}
