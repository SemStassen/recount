// Bun preloads this file on `bun test` (bunfig.toml). Every test suite in this
// repository runs through Vite+ (`vp test run`), so fail fast instead of
// letting Bun's runner shim Vitest imports.
process.stderr.write(
  "\n`bun test` uses Bun's built-in test runner, which does not run this repository's Vitest suites.\n" +
    "Run `vp test run <file>` or `vp run @recount/<package>#test` instead.\n"
);

process.exit(1);
