// The Logo drawing in a 32-unit grid. Logo renders it, and `vp run generate-icons`
// builds the favicons, the tray icon and the desktop app icon from it. Every block has
// a 2-unit corner radius; the tile radius is that radius plus the 6-unit padding, so the corners share a center.
export const logoMark = {
  size: 32,
  tileRadius: 8,
  blockPaths: [
    "M8 6h2a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z",
    "M16 6h3a5 5 0 0 1 0 10h-3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z",
    "M20 18h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z",
  ],
} as const;
