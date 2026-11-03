import { Effect, Schema } from "effect";

/** The browser could not read or encode the image. */
class CropImageError extends Schema.TaggedError<CropImageError>()(
  "image/CropImageError",
  {}
) {}

/** The part of an image to keep. */
export interface ImageCrop {
  /** The region to keep, in pixels of the rotated image. */
  readonly area: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  /** Clockwise, in degrees. */
  readonly rotation: number;
}

interface CropImageOptions extends ImageCrop {
  /** The output size, in pixels. */
  readonly width: number;
  readonly height: number;
}

/** Rotates the image, cuts the area out of it, and scales it to the output size. */
export const cropImage = Effect.fn("cropImage")(function* (
  file: Blob,
  { area, rotation, width, height }: CropImageOptions
) {
  const bitmap = yield* Effect.tryPromise({
    try: async () => await createImageBitmap(file),
    catch: () => new CropImageError(),
  });

  const radians = (rotation * Math.PI) / 180;
  const sin = Math.abs(Math.sin(radians));
  const cos = Math.abs(Math.cos(radians));

  const rotated = new OffscreenCanvas(
    Math.round(bitmap.width * cos + bitmap.height * sin),
    Math.round(bitmap.width * sin + bitmap.height * cos)
  );

  const rotatedContext = rotated.getContext("2d");

  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");

  if (rotatedContext === null || context === null) {
    return yield* new CropImageError();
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
    width,
    height
  );

  // Browsers without a WebP encoder return a PNG.
  const blob = yield* Effect.tryPromise({
    try: async () =>
      await canvas.convertToBlob({ type: "image/webp", quality: 0.9 }),
    catch: () => new CropImageError(),
  });

  return {
    blob,
    contentType:
      blob.type === "image/webp"
        ? ("image/webp" as const)
        : ("image/png" as const),
  };
});
