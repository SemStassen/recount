import * as stylex from "@stylexjs/stylex";

export const colorVars = stylex.defineVars({
  background: "oklch(1 0 0)",
  foreground: "oklch(0.145 0 0)",
  card: "oklch(1 0 0)",
  cardForeground: "oklch(0.145 0 0)",
  popover: "oklch(1 0 0)",
  popoverForeground: "oklch(0.145 0 0)",

  primary: "oklch(0.555 0.163 48.998)",
  primaryHover: "oklch(0.555 0.163 48.998 / 0.8)",
  primaryForeground: "oklch(0.987 0.022 95.277)",

  secondary: "oklch(0.967 0.001 286.375)",
  secondaryHover: "oklch(0.967 0.001 286.375 / 0.8)",
  secondaryForeground: "oklch(0.21 0.006 285.885)",

  muted: "oklch(0.97 0 0)",
  mutedForeground: "oklch(0.556 0 0)",
  accent: "oklch(0.97 0 0)",
  accentForeground: "oklch(0.205 0 0)",
  destructive: "oklch(0.577 0.245 27.325)",
  border: "oklch(0.922 0 0)",
  input: "oklch(0.922 0 0)",
  ring: "oklch(0.555 0.163 48.998)",
} as const);

export const radiusVars = stylex.defineVars({
  none: "0px",
  md: "6px",
  lg: "8px",
  full: "9999px",
} as const);

export const fontSizeVars = stylex.defineVars({
  xs: "0.75rem",
  sm: "0.875rem",
  md: "1rem",
  lg: "1.125rem",
} as const);

export const fontWeightVars = stylex.defineConsts({
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
} as const);

export const fontFamilyVars = stylex.defineConsts({
  sans: "var(--font-sans)",
  monospace: "var(--font-monospace)",
});

export const sizeVars = stylex.defineConsts({
  controlMd: "32px",
  controlXl: "44px",
} as const);

export const spacingVars = stylex.defineConsts({
  "0": "0px",
  "1.5": "6px",
  "2": "8px",
  "2.5": "10px",
  "3": "12px",
  "4": "16px",
  "6": "24px",
  "12": "48px",
} as const);
