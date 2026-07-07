import * as stylex from "@stylexjs/stylex";

export const colorVars = stylex.defineVars({
  background: "oklch(1 0 0)",
  foreground: "oklch(0.145 0 0)",
  card: "oklch(1 0 0)",
  cardForeground: "oklch(0.145 0 0)",
  popover: "oklch(1 0 0)",
  popoverForeground: "oklch(0.145 0 0)",
  primary: "oklch(0.555 0.163 48.998)",
  primaryForeground: "oklch(0.987 0.022 95.277)",
  secondary: "oklch(0.967 0.001 286.375)",
  secondaryForeground: "oklch(0.21 0.006 285.885)",
  muted: "oklch(0.97 0 0)",
  mutedForeground: "oklch(0.556 0 0)",
  accent: "oklch(0.97 0 0)",
  accentForeground: "oklch(0.205 0 0)",
  destructive: "oklch(0.577 0.245 27.325)",
  border: "oklch(0.922 0 0)",
  input: "oklch(0.922 0 0)",
  ring: "oklch(0.708 0 0)",
});

export const radiusVars = stylex.defineVars({
  none: "0px",
  md: "6px",
  lg: "8px",
  full: "9999px",
});

// :root {
//   --background: oklch(1 0 0);
//   --foreground: oklch(0.145 0 0);
//   --card: oklch(1 0 0);
//   --card-foreground: oklch(0.145 0 0);
//   --popover: oklch(1 0 0);
//   --popover-foreground: oklch(0.145 0 0);
//   --primary: oklch(0.555 0.163 48.998);
//   --primary-foreground: oklch(0.987 0.022 95.277);
//   --secondary: oklch(0.967 0.001 286.375);
//   --secondary-foreground: oklch(0.21 0.006 285.885);
//   --muted: oklch(0.97 0 0);
//   --muted-foreground: oklch(0.556 0 0);
//   --accent: oklch(0.97 0 0);
//   --accent-foreground: oklch(0.205 0 0);
//   --destructive: oklch(0.577 0.245 27.325);
//   --border: oklch(0.922 0 0);
//   --input: oklch(0.922 0 0);
//   --ring: oklch(0.708 0 0);
//   --chart-1: oklch(0.87 0 0);
//   --chart-2: oklch(0.556 0 0);
//   --chart-3: oklch(0.439 0 0);
//   --chart-4: oklch(0.371 0 0);
//   --chart-5: oklch(0.269 0 0);
//   --radius: 0.625rem;
//   --sidebar: oklch(0.985 0 0);
//   --sidebar-foreground: oklch(0.145 0 0);
//   --sidebar-primary: oklch(0.666 0.179 58.318);
//   --sidebar-primary-foreground: oklch(0.987 0.022 95.277);
//   --sidebar-accent: oklch(0.97 0 0);
//   --sidebar-accent-foreground: oklch(0.205 0 0);
//   --sidebar-border: oklch(0.922 0 0);
//   --sidebar-ring: oklch(0.708 0 0);
// }

// .dark {
//   --background: oklch(0.145 0 0);
//   --foreground: oklch(0.985 0 0);
//   --card: oklch(0.205 0 0);
//   --card-foreground: oklch(0.985 0 0);
//   --popover: oklch(0.205 0 0);
//   --popover-foreground: oklch(0.985 0 0);
//   --primary: oklch(0.473 0.137 46.201);
//   --primary-foreground: oklch(0.987 0.022 95.277);
//   --secondary: oklch(0.274 0.006 286.033);
//   --secondary-foreground: oklch(0.985 0 0);
//   --muted: oklch(0.269 0 0);
//   --muted-foreground: oklch(0.708 0 0);
//   --accent: oklch(0.269 0 0);
//   --accent-foreground: oklch(0.985 0 0);
//   --destructive: oklch(0.704 0.191 22.216);
//   --border: oklch(1 0 0 / 10%);
//   --input: oklch(1 0 0 / 15%);
//   --ring: oklch(0.556 0 0);
//   --chart-1: oklch(0.87 0 0);
//   --chart-2: oklch(0.556 0 0);
//   --chart-3: oklch(0.439 0 0);
//   --chart-4: oklch(0.371 0 0);
//   --chart-5: oklch(0.269 0 0);
//   --sidebar: oklch(0.205 0 0);
//   --sidebar-foreground: oklch(0.985 0 0);
//   --sidebar-primary: oklch(0.769 0.188 70.08);
//   --sidebar-primary-foreground: oklch(0.279 0.077 45.635);
//   --sidebar-accent: oklch(0.269 0 0);
//   --sidebar-accent-foreground: oklch(0.985 0 0);
//   --sidebar-border: oklch(1 0 0 / 10%);
//   --sidebar-ring: oklch(0.556 0 0);
// }
