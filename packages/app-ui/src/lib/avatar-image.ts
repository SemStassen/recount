const avatarSidePx = 256;

interface AvatarImage {
  readonly blob: Blob;
  readonly contentType: "image/png" | "image/webp";
}

/** Crops the image to its center square and scales it to the stored size. */
export async function makeAvatarImage(file: Blob): Promise<AvatarImage> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);

  const canvas = new OffscreenCanvas(avatarSidePx, avatarSidePx);
  const context = canvas.getContext("2d");

  if (context === null) {
    throw new Error("Canvas 2D context is not available");
  }

  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    avatarSidePx,
    avatarSidePx
  );
  bitmap.close();

  // Browsers without a WebP encoder return a PNG.
  const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.9 });

  return {
    blob,
    contentType: blob.type === "image/webp" ? "image/webp" : "image/png",
  };
}
