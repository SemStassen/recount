import ultraciteOxlintAntiSlop from "ultracite/oxlint/anti-slop";
import ultraciteOxlintCore from "ultracite/oxlint/core";
import ultraciteOxlintLandmines from "ultracite/oxlint/landmines";
import ultraciteOxlintTanstack from "ultracite/oxlint/tanstack";
import type { OxlintConfig, OxlintOverride } from "vite-plus/lint";

import { effectLint } from "./effect.ts";
import { reactLint, testLint } from "./presets.ts";
import recountPlugin from "./recount/index.ts";

// Backend `routes/` directories, such as runtime-server's src/http/routes, are not file routes.
const scopeOverrides = (
  scope: string,
  overrides: Array<OxlintOverride>
): Array<OxlintOverride> =>
  overrides.map((override) => ({
    ...override,
    files: override.files.map((file) => `${scope}/${file}`),
  }));

// `effecttsgo/prefer-barrel-import` keeps `effect` on its barrels. The platform
// barrels re-export every adapter, including ones whose optional peers (such as
// redis) are not installed, so those import per module.
const restrictedImportPatterns = [
  {
    regex: "^@effect/platform-[a-z]+$",
    message:
      'Import platform modules per module, e.g. "@effect/platform-node/NodeRuntime".',
  },
];

const backendRestrictedImportPaths = [
  {
    name: "vitest",
    message: "Import test APIs from @effect/vitest.",
  },
  {
    name: "vite-plus/test",
    message: "Import test APIs from @effect/vitest.",
  },
];

const scopedRecountRules = new Set([
  "effect-die-requires-error",
  "effect-requires-concurrency",
  "no-manual-effect-runtime-in-tests",
]);

const recountRules = Object.fromEntries(
  Object.keys(recountPlugin.rules)
    .filter((rule) => !scopedRecountRules.has(rule))
    .map((rule) => [`recount/${rule}`, "error"])
);

export const lintConfig = {
  // Anti-slop follows core: it turns off core rules whose autofixes loop with its own.
  extends: [
    ultraciteOxlintCore,
    ultraciteOxlintAntiSlop,
    ultraciteOxlintLandmines,
    testLint,
    effectLint,
  ],
  // Oxlint does not take env or ignorePatterns from extended configs.
  env: ultraciteOxlintCore.env,
  ignorePatterns: [
    ...ultraciteOxlintCore.ignorePatterns,
    ".agent/**",
    ".agent_sources/**",
    ".agents/**",
    ".claude/**",
    ".codex/**",
    ".continue/**",
    ".cursor/**",
    ".gemini/**",
    ".opencode/**",
    ".pi/**",
    ".roo/**",
    ".windsurf/**",
    "tools/oxlint/anti-slop-effect/**",
    "tools/oxlint/ratstack/**",
    "apps/desktop/native/screenpipe/**",
  ],
  options: {
    typeAware: true,
    typeCheck: true,
    denyWarnings: true,
    reportUnusedDisableDirectives: "error",
  },
  jsPlugins: [
    { name: "recount", specifier: "./tools/oxlint/recount/index.ts" },
    { name: "ratstack", specifier: "./tools/oxlint/ratstack/index.ts" },
    {
      name: "anti-slop-effect",
      specifier: "./tools/oxlint/anti-slop-effect/index.ts",
    },
    { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
    "@stylexjs/eslint-plugin",
    // Knip reads jsPlugins only from the root config.
    ...ultraciteOxlintLandmines.jsPlugins,
  ],
  rules: {
    ...recountRules,
    "ratstack/acquire-release-constructs-in-acquire-body": "error",
    "ratstack/retain-needs-stage-policy": "error",
    // Callback-name heuristics misclassify Effect combinators such as tapError.
    "promise/prefer-await-to-callbacks": "off",
    // @effect/vitest re-exports Vitest and adds it.effect; frontend packages override this below.
    "eslint/no-restricted-imports": [
      "error",
      {
        paths: backendRestrictedImportPaths,
        patterns: restrictedImportPatterns,
      },
    ],
    "@stylexjs/no-unused": "error",
    "@stylexjs/sort-keys": "error",
    "@stylexjs/valid-shorthands": "error",
    "@stylexjs/valid-styles": "error",
    "anti-slop-effect/no-manual-tag-comparison": "error",
    "anti-slop-effect/no-manual-tagged-construction": "error",
    "anti-slop-effect/no-manual-tagged-type": "error",
    "anti-slop-effect/prefer-tagged-error-handling": "error",
    "anti-slop-effect/require-cause-when-narrowing": "error",
    "anti-slop-effect/require-operation-span": "error",
    // Comments that say what the code cannot stay (AGENTS.md).
    "landmines-style/no-comments": "off",
    // Return types on exported functions are contracts, and they keep type checking fast.
    "landmines-types/no-explicit-return-types": "off",
    // Tests live in `src` beside one file or in the package's `tests/`, with `harness/` and `fixtures/` (docs/guides/testing.md).
    "landmines-structure/test-file-names": "off",
    "landmines-structure/colocated-tests": "off",
    // Fakes sit at Effect Layers and the typed app-ui RPC client, not MSW (docs/guides/testing.md).
    "landmines-testing/no-test-doubles": "off",
    // The Command conformance check runs every Workspace Command in one test, 3 to 4 seconds when idle.
    // The Bun host test boots a Bun process on a new database; its log waits bound each step.
    "landmines-testing/no-flake-masking": [
      "error",
      {
        allow: {
          "packages/runtime-server/tests/command/command-fuzz.test.ts": 1,
          "apps/core/tests/bun-host.process.test.ts": 1,
        },
      },
    ],
    // A service's `XShape` interface is the repository convention.
    "anti-slop/no-shape-in-symbol-names": "off",
    "vite-plus/prefer-vite-plus-imports": "error",
    "typescript/no-unnecessary-condition": [
      "error",
      { allowConstantLoopConditions: "only-allowed-literals" },
    ],
    "eslint/func-names": [
      "error",
      "as-needed",
      {
        generators: "never",
      },
    ],
    // `== null` is the one comparison for a value that can be missing, null or undefined.
    "eslint/no-eq-null": "off",
    "eslint/eqeqeq": ["error", "always", { null: "ignore" }],
    // Objects are always truthy, so a nullable object may be tested directly.
    "typescript/strict-boolean-expressions": [
      "error",
      {
        allowString: false,
        allowNumber: false,
        allowNullableObject: true,
        allowNullableBoolean: false,
        allowNullableString: false,
        allowNullableNumber: false,
        allowNullableEnum: false,
        allowAny: false,
      },
    ],
    "eslint/func-style": [
      "error",
      "declaration",
      { allowArrowFunctions: true },
    ],
    "eslint/max-classes-per-file": "off",
    "eslint/max-depth": "error",
    "eslint/no-implicit-coercion": "error",
    "eslint/no-useless-assignment": "error",
    "promise/no-return-in-finally": "error",
    "typescript/prefer-optional-chain": "error",
    "unicorn/no-useless-iterator-to-array": "error",
    "unicorn/prefer-top-level-await": "error",
    "import/no-default-export": "error",
    "eslint/sort-keys": "off",
    "import/extensions": [
      "error",
      "always",
      { ignorePackages: true, checkTypeImports: true },
    ],
    // Effect's Schema.TaggedError superclass is a factory, not an error throw.
    "unicorn/throw-new-error": "off",
    // Effect's data-first APIs (Effect.forEach, Array.map) take the callback second, which the rule reads as a thisArg.
    "unicorn/no-array-method-this-argument": "off",
    "typescript/array-type": ["error", { default: "generic" }],
    // TanStack Router stops a loader by throwing its redirect or not-found value.
    "typescript/only-throw-error": [
      "error",
      {
        allow: [
          {
            from: "package",
            package: "@tanstack/router-core",
            name: ["Redirect", "NotFoundError"],
          },
        ],
      },
    ],
  },
  overrides: [
    {
      files: ["apps/**", "packages/**"],
      rules: {
        "recount/effect-requires-concurrency": "error",
        "recount/effect-die-requires-error": "error",
        "ratstack/no-shared-pending-cache": "error",
        "ratstack/no-sleep-in-loop": "error",
        "ratstack/shared-waiters": "error",
      },
    },
    {
      files: ["**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts", "**/*.spec.tsx"],
      rules: {
        "recount/effect-requires-concurrency": "off",
        "recount/no-manual-effect-runtime-in-tests": "error",
        "ratstack/no-shared-pending-cache": "off",
        "ratstack/no-sleep-in-loop": "off",
        "ratstack/shared-waiters": "off",
        // Fixtures build fixed dates; tests control "now" through TestClock.
        "effecttsgo/global-date": "off",
        "effecttsgo/global-date-in-effect": "off",
      },
    },
    {
      files: ["**/tests/**/*.ts", "**/tests/**/*.tsx"],
      rules: {
        "ratstack/no-shared-pending-cache": "off",
        "ratstack/no-sleep-in-loop": "off",
        "ratstack/shared-waiters": "off",
      },
    },
    {
      files: [
        "packages/app-ui/**",
        "packages/ui/**",
        "apps/desktop/src/renderer/**",
      ],
      plugins: reactLint.plugins,
      rules: {
        ...reactLint.rules,
        // React code runs outside Effect, so these globals have no Effect service to use.
        "effecttsgo/global-console": "off",
        "effecttsgo/global-timers": "off",
        // Browser tabs serve one user, so lazy SDK initialization caches do not cross requests.
        "ratstack/no-shared-pending-cache": "off",
        // Frontend tests exercise plain functions and components with plain Vitest.
        "recount/no-manual-effect-runtime-in-tests": "off",
        // vi.mock hoists only when vi comes from vite-plus/test. Property tests use it.prop from @effect/vitest.
        "eslint/no-restricted-imports": [
          "error",
          {
            paths: [
              {
                name: "vitest",
                message: "Import test APIs from vite-plus/test.",
              },
            ],
            patterns: restrictedImportPatterns,
          },
        ],
      },
    },
    {
      // Package entry points are barrels by design.
      files: [
        "packages/*/src/**/index.ts",
        "packages/*/src/**/operations.ts",
        "packages/*/src/**/ports.ts",
        "packages/*/src/**/adapters.ts",
      ],
      rules: { "oxc/no-barrel-file": "off" },
    },
    {
      // These tools load the module's default export.
      files: [
        "**/vite.config.ts",
        "**/drizzle*.config.ts",
        "**/worker.ts",
        "stacks/*/alchemy.run.ts",
        "tools/oxlint/recount/index.ts",
      ],
      rules: { "import/no-default-export": "off" },
    },
    {
      // Electron's test harness fakes run on Node, where events are EventEmitters.
      files: ["apps/desktop/tests/harness/electron.ts"],
      rules: { "unicorn/prefer-event-target": "off" },
    },
    {
      // Oxlint and Vite load these modules synchronously, outside an Effect runtime.
      files: ["tools/oxlint/**", "**/vite.config.ts"],
      rules: { "effecttsgo/node-builtin-import": "off" },
    },
    {
      // Vite's env enters these apps here, decoded by a schema.
      files: ["apps/landing/src/env.ts", "packages/app-ui/src/env.ts"],
      rules: { "recount/no-direct-env": "off" },
    },
    {
      files: ["**/*.ts", "**/*.tsx"],
      // The JS rule flags valid schema value/type pairs; TypeScript checks redeclarations.
      rules: { "eslint/no-redeclare": "off" },
    },
    ...scopeOverrides("packages/app-ui", ultraciteOxlintTanstack.overrides),
    {
      files: ["apps/landing/**"],
      ...reactLint,
    },
    ...scopeOverrides("apps/landing", ultraciteOxlintTanstack.overrides),
  ],
} satisfies OxlintConfig;
