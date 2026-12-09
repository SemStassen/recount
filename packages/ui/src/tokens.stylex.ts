import * as stylex from "@stylexjs/stylex";

// Named literally, so plain CSS can paint the page before the app mounts.
export const $documentColor = stylex.defineVars({
  "--document-background": "light-dark(oklch(1 0 0), oklch(0.205 0 0))",
  "--document-foreground": "light-dark(oklch(0.145 0 0), oklch(0.93 0 0))",
});

// Every color resolves through the color-scheme in effect, so dark mode needs no theme class.
export const $color = stylex.defineVars({
  background: $documentColor["--document-background"],
  foreground: $documentColor["--document-foreground"],
  card: "light-dark(oklch(1 0 0), oklch(0.235 0 0))",
  cardForeground: "light-dark(oklch(0.145 0 0), oklch(0.93 0 0))",
  popover: "light-dark(oklch(1 0 0), oklch(0.255 0 0))",
  popoverForeground: "light-dark(oklch(0.145 0 0), oklch(0.93 0 0))",
  primary: "light-dark(oklch(0.555 0.163 48.998), oklch(0.6 0.17 45))",
  primaryHover:
    "light-dark(oklch(0.555 0.163 48.998 / 0.8), oklch(0.6 0.17 45 / 0.8))",
  primaryForeground: "oklch(0.987 0.022 95.277)",
  secondary: "light-dark(oklch(0.967 0.001 286.375), oklch(0.3 0 0))",
  secondaryHover: "light-dark(oklch(0.935 0 0), oklch(0.34 0 0))",
  secondaryForeground: "light-dark(oklch(0.21 0.006 285.885), oklch(0.93 0 0))",
  muted: "light-dark(oklch(0.965 0 0), oklch(0.275 0 0))",
  mutedForeground: "light-dark(oklch(0.556 0 0), oklch(0.7 0 0))",
  accent: "light-dark(oklch(0.94 0 0), oklch(0.31 0 0))",
  accentForeground: "light-dark(oklch(0.205 0 0), oklch(0.93 0 0))",
  destructive: "light-dark(oklch(0.577 0.245 27.325), oklch(0.6 0.2 25))",
  destructiveHover: "light-dark(oklch(0.52 0.245 27.325), oklch(0.65 0.2 25))",
  destructiveForeground: "oklch(1 0 0)",
  success: "light-dark(oklch(0.55 0.14 155), oklch(0.7 0.14 155))",
  warning: "light-dark(oklch(0.68 0.15 75), oklch(0.78 0.14 75))",
  border: "light-dark(oklch(0.9 0 0), oklch(1 0 0 / 0.1))",
  borderStrong: "light-dark(oklch(0.82 0 0), oklch(1 0 0 / 0.2))",
  input: "light-dark(oklch(0.88 0 0), oklch(1 0 0 / 0.16))",
  ring: "light-dark(oklch(0.555 0.163 48.998), oklch(0.6 0.17 45))",
  backdrop: "rgb(7 11 18 / 0.4)",
});

export const $radius = stylex.defineConsts({
  none: "0px",
  sm: "4px",
  md: "6px",
  lg: "8px",
  xl: "12px",
  full: "9999px",
} as const);

export const $fontSize = stylex.defineConsts({
  xxs: "0.625rem",
  xs: "0.75rem",
  sm: "0.875rem",
  md: "1rem",
  lg: "1.125rem",
  xl: "1.25rem",
  "2xl": "1.5rem",
} as const);

export const $fontWeight = stylex.defineConsts({
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
} as const);

export const $fontFamily = stylex.defineConsts({
  sans: "var(--font-sans)",
  monospace: "var(--font-monospace)",
});

export const $controlHeight = stylex.defineConsts({
  sm: "28px",
  md: "32px",
  xl: "44px",
} as const);

export const $duration = stylex.defineConsts({
  fast: "120ms",
  normal: "300ms",
} as const);

export const $easing = stylex.defineConsts({
  standard: "cubic-bezier(0.2, 0, 0, 1)",
} as const);

export const $spacing = stylex.defineConsts({
  "0": "0px",
  "0.5": "2px",
  "1": "4px",
  "1.5": "6px",
  "2": "8px",
  "2.5": "10px",
  "3": "12px",
  "3.5": "14px",
  "4": "16px",
  "4.5": "18px",
  "5": "20px",
  "6": "24px",
  "7": "28px",
  "8": "32px",
  "10": "40px",
  "12": "48px",
  "16": "64px",
} as const);

export const $breakpoint = stylex.defineConsts({
  mobile: "@media (width < 768px)",
} as const);

export const $zIndex = stylex.defineConsts({
  base: 0,
  overlay: 30,
  toast: 50,
} as const);

export const $boxShadow = stylex.defineConsts({
  xs: "0 1px 2px lch(0% 0 0 / 0.06)",
  sm: "0 2px 6px lch(0% 0 0 / 0.1)",
  md: "0 8px 24px lch(0% 0 0 / 0.1), 0 0 0 1px lch(0% 0 0 / 0.03)",
  lg: "0 16px 40px lch(0% 0 0 / 0.18), 0 0 0 1px lch(0% 0 0 / 0.04)",
} as const);
