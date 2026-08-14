import { Database } from "@recount/db";
import { Email } from "@recount/kernel";
import { Mailer } from "@recount/notifications";
import { betterAuth } from "better-auth";
import { bearer, emailOTP } from "better-auth/plugins";
import { Effect, Layer, Schema, Context, Config } from "effect";

import { makeBetterAuthAdapter } from "./adapter.ts";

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
        url: Config.string("BETTER_AUTH_URL"),
      });

      const db = yield* Database;
      const mailer = yield* Mailer;

      const services = yield* Effect.context<Database | Mailer>();
      const runPromise = Effect.runPromiseWith(services);

      const betterAuthClient = betterAuth({
        appName: "Recount",
        secret: config.secret,
        baseURL: config.url,
        database: makeBetterAuthAdapter(db.drizzle),
        trustedOrigins: ["http://localhost:3000"],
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
            createdAt: "createdAt",
            emailVerified: "emailVerified",
            image: "imageUrl",
            name: "fullName",
            updatedAt: "updatedAt",
          },
        },
        session: {
          storeSessionInDatabase: false,
          modelName: "sessions",
          fields: {
            createdAt: "createdAt",
            expiresAt: "expiresAt",
            ipAddress: "ipAddress",
            token: "sessionToken",
            updatedAt: "updatedAt",
            userAgent: "userAgent",
            userId: "userId",
          },
        },
        account: {
          modelName: "accounts",
          fields: {
            accessToken: "accessToken",
            accessTokenExpiresAt: "accessTokenExpiresAt",
            accountId: "accountId",
            createdAt: "createdAt",
            idToken: "idToken",
            providerId: "providerId",
            refreshToken: "refreshToken",
            refreshTokenExpiresAt: "refreshTokenExpiresAt",
            updatedAt: "updatedAt",
            userId: "userId",
          },
        },
        verification: {
          modelName: "verifications",
          fields: {
            expiresAt: "expiresAt",
            createdAt: "createdAt",
            updatedAt: "updatedAt",
          },
        },
        plugins: [
          bearer({
            requireSignature: true,
          }),
          emailOTP({
            sendVerificationOTP: async ({ email: rawEmail, otp, type }) => {
              await runPromise(
                Effect.gen(function* () {
                  const email = yield* Email.makeEffect(rawEmail);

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
