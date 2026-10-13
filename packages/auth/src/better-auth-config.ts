import type { HttpUrlString } from "@recount/kernel";
import { Config, Context, Layer, Schema } from "effect";
import type { Redacted } from "effect";

import { HttpOrigin } from "./origins.ts";

const secretConfig = Config.schema(
  Schema.Redacted(Schema.NonEmptyString),
  "BETTER_AUTH_SECRET"
);

const trustedOriginsConfig = Config.Array(HttpOrigin, "TRUSTED_ORIGINS");

export class BetterAuthConfig extends Context.Service<
  BetterAuthConfig,
  {
    readonly secret: Redacted.Redacted;
    readonly url: typeof HttpUrlString.Type;
    readonly trustedOrigins: ReadonlyArray<typeof HttpOrigin.Type>;
  }
>()("@recount/auth/BetterAuthConfig") {
  static readonly secretConfig = secretConfig;

  static readonly trustedOriginsConfig = trustedOriginsConfig;

  static readonly layerFrom = (config: typeof BetterAuthConfig.Service) =>
    Layer.succeed(BetterAuthConfig, config);
}
