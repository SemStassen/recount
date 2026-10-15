// Intentionally duplicate the UI's light-theme values in email-safe form,
// keeping notification rendering independent of StyleX and the web build.
export const emailTokens = {
  color: {
    background: "#ffffff",
    foreground: "#0a0a0a",
    muted: "#f3f3f3",
    mutedForeground: "#737373",
    primary: "#bb4d00",
    primaryForeground: "#fffbeb",
  },
  fontSize: {
    sm: "14px",
    md: "16px",
    xl: "20px",
  },
  fontWeight: { medium: 500, bold: 700 },
  radius: { md: "6px" },
  spacing: {
    "1": "4px",
    "3": "12px",
    "4": "16px",
    "6": "24px",
    "8": "32px",
    "10": "40px",
  },
  fontFamily: {
    sans: '"Geist", Arial, sans-serif',
    monospace: '"Geist Mono", "Courier New", monospace',
  },
} as const;
