/* oxlint-disable typescript/no-unsafe-assignment -- It runs before any module loads, so the stored JSON can't go through Schema. */
// Applies a stored light or dark choice before first paint, so the page never shows the
// other scheme while the app loads. It reads what `settingsAtom` (src/atoms/settings.ts)
// stores, so the key and values must stay in step with it.
{
  const { theme } = JSON.parse(
    localStorage.getItem("recount.settings") ?? "{}"
  );

  if (theme === "light" || theme === "dark") {
    document.documentElement.style.colorScheme = theme;
  }
}
