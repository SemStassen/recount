import { Effect, Schema } from "effect";
import type { Area } from "react-easy-crop";

const avatarSidePx = 256;

/** The browser could not read or encode the picked image. */
class AvatarImageError extends Schema.TaggedError<AvatarImageError>()(
  "avatar/AvatarImageError",
  {}
) {}

/** Cuts the area out of the image and scales it to the stored size. */
export const makeAvatarImage = Effect.fn("makeAvatarImage")(function* (
  file: Blob,
  area: Area
) {
  const bitmap = yield* Effect.tryPromise({
    try: async () => await createImageBitmap(file),
    catch: () => new AvatarImageError(),
  });

  const canvas = new OffscreenCanvas(avatarSidePx, avatarSidePx);
  const context = canvas.getContext("2d");

  if (context === null) {
    return yield* new AvatarImageError();
  }

  context.drawImage(
    bitmap,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    avatarSidePx,
    avatarSidePx
  );
  bitmap.close();

  // Browsers without a WebP encoder return a PNG.
  const blob = yield* Effect.tryPromise({
    try: async () =>
      await canvas.convertToBlob({ type: "image/webp", quality: 0.9 }),
    catch: () => new AvatarImageError(),
  });

  return {
    blob,
    contentType:
      blob.type === "image/webp"
        ? ("image/webp" as const)
        : ("image/png" as const),
  };
});
