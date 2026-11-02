import { Effect, Schema } from "effect";
import type { Area } from "react-easy-crop";

const avatarSidePx = 256;

/** The browser could not read or encode the picked image. */
class AvatarImageError extends Schema.TaggedError<AvatarImageError>()(
  "avatar/AvatarImageError",
  {}
) {}

/** Rotates the image, cuts the area out of it, and scales it to the stored size. */
export const makeAvatarImage = Effect.fn("makeAvatarImage")(function* (
  file: Blob,
  area: Area,
  /** Clockwise, in degrees. The area is relative to the rotated image. */
  rotation: number
) {
  const bitmap = yield* Effect.tryPromise({
    try: async () => await createImageBitmap(file),
    catch: () => new AvatarImageError(),
  });

  const radians = (rotation * Math.PI) / 180;
  const sin = Math.abs(Math.sin(radians));
  const cos = Math.abs(Math.cos(radians));

  const rotated = new OffscreenCanvas(
    Math.round(bitmap.width * cos + bitmap.height * sin),
    Math.round(bitmap.width * sin + bitmap.height * cos)
  );

  const rotatedContext = rotated.getContext("2d");

  const canvas = new OffscreenCanvas(avatarSidePx, avatarSidePx);
  const context = canvas.getContext("2d");

  if (rotatedContext === null || context === null) {
    return yield* new AvatarImageError();
  }

  rotatedContext.translate(rotated.width / 2, rotated.height / 2);
  rotatedContext.rotate(radians);
  rotatedContext.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  bitmap.close();

  context.drawImage(
    rotated,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    avatarSidePx,
    avatarSidePx
  );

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
