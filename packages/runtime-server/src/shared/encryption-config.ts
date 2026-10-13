import { Config, Context, Layer, Schema } from "effect";

const config = Config.all({
  key: Config.schema(Schema.Redacted(Schema.NonEmptyString), "ENCRYPTION_KEY"),
});

export class EncryptionConfig extends Context.Service<
  EncryptionConfig,
  Config.Success<typeof config>
>()("@recount/runtime-server/EncryptionConfig") {
  static readonly config = config;

  static readonly layerFrom = (
    resolvedConfig: typeof EncryptionConfig.Service
  ) => Layer.succeed(EncryptionConfig, resolvedConfig);
}
