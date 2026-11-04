import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { Effect, FileSystem, Path } from "effect";
import sharp from "sharp";

import { logoMark } from "../../packages/ui/src/components/logo-mark.ts";

// The primary and primaryForeground tokens in sRGB, because icon renderers do not read oklch.
const lightColors = { tile: "#bb4d00", mark: "#fffbeb" };

const darkColors = { tile: "#f54900", mark: "#171717" };

const makeSvg = ({
  pixels,
  tileRadius,
  padding = 0,
  style,
}: {
  pixels?: number;
  tileRadius?: number;
  padding?: number;
  style?: string;
}) => {
  const size =
    pixels === undefined ? "" : ` width="${pixels}" height="${pixels}"`;

  const tile =
    tileRadius === undefined
      ? ""
      : `<rect class="tile" width="${logoMark.size}" height="${logoMark.size}" rx="${tileRadius}"/>`;

  const blocks = logoMark.blockPaths.map((path) => `<path d="${path}"/>`);

  const styleSheet = style === undefined ? "" : `<style>${style}</style>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-padding} ${-padding} ${logoMark.size + 2 * padding} ${logoMark.size + 2 * padding}"${size}>${styleSheet}${tile}<g class="mark">${blocks.join("")}</g></svg>\n`;
};

const colorStyle = ({ tile, mark }: { tile: string; mark: string }) =>
  `.tile{fill:${tile}}.mark{fill:${mark}}`;

const faviconSvg = makeSvg({
  tileRadius: logoMark.tileRadius,
  style: `${colorStyle(lightColors)}@media (prefers-color-scheme:dark){${colorStyle(darkColors)}}`,
});

// Icon Composer stores colors as sRGB components between 0 and 1.
const iconComposerColor = (hex: string) =>
  `srgb:${[1, 3, 5].map((index) => (Number.parseInt(hex.slice(index, index + 2), 16) / 255).toFixed(5)).join(",")},1.00000`;

const renderPng = (svg: string) =>
  Effect.promise(async () => await sharp(Buffer.from(svg)).png().toBuffer());

// An ICO file is a directory of PNG images, one per size.
const makeIco = (images: ReadonlyArray<{ pixels: number; png: Buffer }>) => {
  const header = Buffer.alloc(6 + images.length * 16);
  let offset = header.length;

  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  for (const [index, { pixels, png }] of images.entries()) {
    const entry = 6 + index * 16;

    header.writeUInt8(pixels, entry);
    header.writeUInt8(pixels, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  }

  return Buffer.concat([header, ...images.map(({ png }) => png)]);
};

const generateIcons = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const rootDirectory = yield* path.fromFileUrl(
    new URL("../..", import.meta.url)
  );

  const pngs = yield* Effect.forEach([16, 32], (pixels) =>
    renderPng(
      makeSvg({
        pixels,
        tileRadius: logoMark.tileRadius,
        style: colorStyle(lightColors),
      })
    ).pipe(Effect.map((png) => ({ pixels, png })))
  );

  const ico = makeIco(pngs);

  // iOS rounds the corners itself, so the touch icon has a square tile.
  const appleTouchIcon = yield* renderPng(
    makeSvg({ pixels: 180, tileRadius: 0, style: colorStyle(lightColors) })
  );

  // A template image: macOS uses only its alpha, at 16 pt on Retina menu bars.
  const trayIcon = yield* renderPng(
    makeSvg({ pixels: 32, style: ".mark{fill:#000}" })
  );

  // The development Dock icon, in the classic macOS grid: an 824 px tile on a 1024 px canvas.
  const appIcon = yield* renderPng(
    makeSvg({
      pixels: 1024,
      tileRadius: logoMark.tileRadius,
      padding: (logoMark.size * 100) / 824,
      style: colorStyle(lightColors),
    })
  );

  // An Icon Composer icon, which macOS 26 needs to draw the app icon without a gray frame.
  // The canvas is the 1024 pt tile, so the mark layer is drawn at full size without one.
  const iconComposerIcon = {
    "fill-specializations": [
      { value: { solid: iconComposerColor(lightColors.tile) } },
      {
        appearance: "dark",
        value: { solid: iconComposerColor(darkColors.tile) },
      },
    ],
    groups: [
      {
        layers: [
          {
            name: "mark",
            "image-name": "mark.svg",
            glass: false,
            "fill-specializations": [
              { value: { solid: iconComposerColor(lightColors.mark) } },
              {
                appearance: "dark",
                value: { solid: iconComposerColor(darkColors.mark) },
              },
            ],
          },
        ],
        shadow: { kind: "neutral", opacity: 0.5 },
        translucency: { enabled: true, value: 0.5 },
      },
    ],
    "supported-platforms": { squares: ["macOS"] },
  };

  for (const directory of ["packages/app-ui/public", "apps/landing/public"]) {
    const publicDirectory = path.join(rootDirectory, directory);

    yield* fileSystem.writeFileString(
      path.join(publicDirectory, "favicon.svg"),
      faviconSvg
    );
    yield* fileSystem.writeFile(path.join(publicDirectory, "favicon.ico"), ico);
    yield* fileSystem.writeFile(
      path.join(publicDirectory, "apple-touch-icon.png"),
      appleTouchIcon
    );
  }

  yield* fileSystem.writeFile(
    path.join(rootDirectory, "apps/desktop/src/main/tray-icon.png"),
    trayIcon
  );

  yield* fileSystem.writeFile(
    path.join(rootDirectory, "apps/desktop/resources/app-icon.png"),
    appIcon
  );

  const iconComposerDirectory = path.join(
    rootDirectory,
    "apps/desktop/resources/app-icon.icon"
  );

  yield* fileSystem.makeDirectory(path.join(iconComposerDirectory, "Assets"), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(
    path.join(iconComposerDirectory, "icon.json"),
    `${JSON.stringify(iconComposerIcon, null, 2)}\n`
  );
  yield* fileSystem.writeFileString(
    path.join(iconComposerDirectory, "Assets/mark.svg"),
    // The layer fill colors the mark, so the SVG only gives its shape.
    makeSvg({ pixels: 1024 })
  );
});

BunRuntime.runMain(generateIcons.pipe(Effect.provide(BunServices.layer)));
