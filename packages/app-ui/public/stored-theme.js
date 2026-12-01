// Applies a stored light or dark choice before first paint, so the page never shows the
// other scheme while the app loads. It reads what `settingsAtom` (src/atoms/device-settings.ts)
// stores. Keep the key and the values in sync with it.
try {
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- It runs before any module loads, so the stored JSON can't go through Schema.
  const { theme } = JSON.parse(
    localStorage.getItem("recount.settings") ?? "{}"
  );

  if (theme === "light" || theme === "dark") {
    // oxlint-disable-next-line typescript/no-unsafe-assignment -- It runs before any module loads, so the stored JSON can't go through Schema.
    document.documentElement.style.colorScheme = theme;
  }
} catch {
  document.documentElement.style.removeProperty("color-scheme");
}
