import { Schema } from "effect";

const maxAvatarBytes = 512 * 1024;

export const AvatarImage = Schema.Struct({
  bytes: Schema.Uint8Array.check(Schema.isMaxLength(maxAvatarBytes)),
  contentType: Schema.Literals(["image/png", "image/webp"]),
});

export type AvatarImage = typeof AvatarImage.Type;

/** A null image removes the avatar. */
export const SetAvatarCommand = Schema.Struct({
  image: Schema.NullOr(AvatarImage),
});

export type SetAvatarCommand = typeof SetAvatarCommand.Type;
