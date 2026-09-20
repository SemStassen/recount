import * as stylex from "@stylexjs/stylex";

export const colorVars = stylex.defineVars({
  background: "oklch(1 0 0)",
  foreground: "oklch(0.145 0 0)",
  card: "oklch(1 0 0)",
  cardForeground: "oklch(0.145 0 0)",
  popover: "oklch(0.97 0 0)",
  popoverForeground: "oklch(0.145 0 0)",

  primary: "oklch(0.555 0.163 48.998)",
  primaryHover: "oklch(0.555 0.163 48.998 / 0.8)",
  primaryForeground: "oklch(0.987 0.022 95.277)",

  secondary: "oklch(0.967 0.001 286.375)",
  secondaryHover: "oklch(0.967 0.001 286.375 / 0.8)",
  secondaryForeground: "oklch(0.21 0.006 285.885)",

  muted: "oklch(0.97 0 0)",
  mutedForeground: "oklch(0.556 0 0)",
  accent: "oklch(0.945 0 0)",
  accentForeground: "oklch(0.205 0 0)",
  destructive: "oklch(0.577 0.245 27.325)",
  destructiveHover: "oklch(0.52 0.245 27.325)",
  destructiveForeground: "oklch(1 0 0)",
  success: "oklch(0.55 0.14 155)",
  warning: "oklch(0.68 0.15 75)",
  border: "oklch(0.922 0 0)",
  borderStrong: "oklch(0.86 0 0)",
  input: "oklch(0.922 0 0)",
  ring: "oklch(0.555 0.163 48.998)",
});

export const darkTheme = stylex.createTheme(colorVars, {
  background: "oklch(0.145 0 0)",
  foreground: "oklch(0.985 0 0)",
  card: "oklch(0.205 0 0)",
  cardForeground: "oklch(0.985 0 0)",
  popover: "oklch(0.205 0 0)",
  popoverForeground: "oklch(0.985 0 0)",

  primary: "oklch(0.646 0.222 41.116)",
  primaryHover: "oklch(0.646 0.222 41.116 / 0.8)",
  primaryForeground: "oklch(0.205 0 0)",

  secondary: "oklch(0.269 0 0)",
  secondaryHover: "oklch(0.269 0 0 / 0.8)",
  secondaryForeground: "oklch(0.985 0 0)",

  muted: "oklch(0.269 0 0)",
  mutedForeground: "oklch(0.708 0 0)",
  accent: "oklch(0.32 0 0)",
  accentForeground: "oklch(0.985 0 0)",
  destructive: "oklch(0.704 0.191 22.216)",
  destructiveHover: "oklch(0.76 0.191 22.216)",
  destructiveForeground: "oklch(0.205 0 0)",
  success: "oklch(0.7 0.14 155)",
  warning: "oklch(0.78 0.14 75)",
  border: "oklch(1 0 0 / 0.1)",
  borderStrong: "oklch(1 0 0 / 0.18)",
  input: "oklch(1 0 0 / 0.15)",
  ring: "oklch(0.646 0.222 41.116)",
});

export const radiusVars = stylex.defineConsts({
  none: "0px",
  sm: "4px",
  md: "6px",
  lg: "8px",
  xl: "12px",
  full: "9999px",
} as const);

export const fontSizeVars = stylex.defineConsts({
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

export const controlHeightVars = stylex.defineConsts({
  sm: "28px",
  md: "32px",
  xl: "44px",
} as const);

export const spacingVars = stylex.defineConsts({
  "0": "0px",
  "0.5": "2px",
  "1": "4px",
  "1.5": "6px",
  "2": "8px",
  "2.5": "10px",
  "3": "12px",
  "4": "16px",
  "6": "24px",
  "7": "28px",
  "8": "32px",
  "10": "40px",
  "12": "48px",
  "16": "64px",
} as const);

export const zIndexVars = stylex.defineConsts({
  base: 0,
  popover: 30,
  toast: 50,
} as const);

export const boxShadowVars = stylex.defineConsts({
  xs: "0 1px 1px lch(0% 0 0 / 0.05)",
  sm: "0 1px 3px lch(0% 0 0 / 0.12)",
  md: "0 8px 24px lch(0% 0 0 / 0.08), 0 2px 8px lch(0% 0 0 / 0.06), 0 0 0 1px lch(0% 0 0 / 0.04)",
  lg: "0 24px 64px lch(0% 0 0 / 0.16), 0 8px 24px lch(0% 0 0 / 0.1)",
} as const);
