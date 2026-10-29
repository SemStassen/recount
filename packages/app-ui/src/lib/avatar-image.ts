import type { Area } from "react-easy-crop";

const avatarSidePx = 256;

interface AvatarImage {
  readonly blob: Blob;
  readonly contentType: "image/png" | "image/webp";
}

/** Cuts the area out of the image and scales it to the stored size. */
export async function makeAvatarImage(
  file: Blob,
  area: Area
): Promise<AvatarImage> {
  const bitmap = await createImageBitmap(file);

  const canvas = new OffscreenCanvas(avatarSidePx, avatarSidePx);
  const context = canvas.getContext("2d");

  if (context === null) {
    throw new Error("Canvas 2D context is not available");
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
  const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.9 });

  return {
    blob,
    contentType: blob.type === "image/webp" ? "image/webp" : "image/png",
  };
}
