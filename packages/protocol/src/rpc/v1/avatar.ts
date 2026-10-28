import { Schema } from "effect";

export const AvatarImage = Schema.Struct({
  bytes: Schema.Uint8ArrayFromBase64,
  contentType: Schema.Literals(["image/png", "image/webp"]),
}).annotate({ identifier: "RpcV1AvatarImage" });

export type AvatarImage = typeof AvatarImage.Type;
