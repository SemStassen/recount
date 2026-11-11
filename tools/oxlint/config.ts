// `strict` is `recommended` with every rule as an error: warnings do not fail `vp check`.
import { strict as effectLint } from "@effect/tsgo/oxlint-presets";
import ultraciteOxlintAntiSlop from "ultracite/oxlint/anti-slop";
import ultraciteOxlintCore from "ultracite/oxlint/core";
import ultraciteOxlintTanstack from "ultracite/oxlint/tanstack";
import type { OxlintConfig, OxlintOverride } from "vite-plus/lint";

import { reactLint, testLint } from "./presets.ts";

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

const effectVitestImportPaths = [
  { name: "vitest", message: "Import test APIs from @effect/vitest." },
  { name: "vite-plus/test", message: "Import test APIs from @effect/vitest." },
];

// A type import cannot provide the service, so only a value import is restricted.
const workspaceWriteOrderValueImport = {
  name: "@recount/kernel",
  importNames: ["WorkspaceWriteOrder"],
  allowTypeImports: true,
  message:
    "Only a Transaction adapter provides WorkspaceWriteOrder. Use Transaction.runInWorkspace, and import the type only.",
};

export const lintConfig = {
  // Anti-slop follows core: it turns off core rules whose autofixes loop with its own.
  extends: [ultraciteOxlintCore, ultraciteOxlintAntiSlop, testLint, effectLint],
  ignorePatterns: [
    ".agent/**",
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
    "tools/oxlint/anti-slop/**",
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
    { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
    {
      name: "anti-slop-effect",
      specifier: "./tools/oxlint/anti-slop/effect/index.ts",
    },
    "@stylexjs/eslint-plugin",
  ],
  rules: {
    // `effecttsgo/leaking-requirements` reads this tag.
    "jsdoc/check-tag-names": [
      "error",
      { definedTags: ["effect-leakable-service"] },
    ],
    // These APIs are intentionally used and pinned; per-call warnings add no signal.
    "effecttsgo/unstable-api-usage": "off",
    // Each error's literal `_tag` already makes its type distinct.
    "effecttsgo/schema-class-missing-brand": "off",
    "effecttsgo/any-unknown-in-error-context": "error",
    "effecttsgo/crypto-random-uuid": "error",
    "effecttsgo/crypto-random-uuid-in-effect": "error",
    "effecttsgo/effect-do-notation": "error",
    "effecttsgo/global-console": "error",
    "effecttsgo/global-console-in-effect": "error",
    "effecttsgo/global-date": "error",
    "effecttsgo/global-date-in-effect": "error",
    "effecttsgo/global-fetch": "error",
    "effecttsgo/global-fetch-in-effect": "error",
    "effecttsgo/global-random": "error",
    "effecttsgo/global-random-in-effect": "error",
    "effecttsgo/global-timers": "error",
    "effecttsgo/global-timers-in-effect": "error",
    "effecttsgo/instance-of-schema": "error",
    "effecttsgo/map-map-error-to-map-both": "error",
    "effecttsgo/missing-effect-service-dependency": "error",
    "effecttsgo/nested-effect-gen-yield": "error",
    "effecttsgo/node-builtin-import": "error",
    "effecttsgo/prefer-barrel-import": "error",
    "effecttsgo/prefer-schema-tagged-error": "error",
    "effecttsgo/prefer-schema-type-property": "error",
    "effecttsgo/provide-merge-all-to-array": "error",
    "effecttsgo/schema-union-of-literals": "error",
    "effecttsgo/service-not-as-class": "error",
    "effecttsgo/unnecessary-arrow-block": "error",
    "effecttsgo/unsafe-effect-type-assertion": "error",
    "effecttsgo/yield-in-call-argument": "error",
    // Callback-name heuristics misclassify Effect combinators such as tapError.
    "promise/prefer-await-to-callbacks": "off",
    "recount/boolean-naming": "error",
    "recount/capability-roles": "error",
    "recount/command-tag-matches-binding": "error",
    "recount/component-props-interface": "error",
    "recount/operation-takes-command": "error",
    "recount/identifier-case": "error",
    "recount/import-ownership": "error",
    "recount/layer-naming": "error",
    "recount/no-bound-schema-codec": "error",
    "recount/no-direct-env": "error",
    "recount/effect-fn-wrapper-pipeable": "error",
    "recount/directive-reason": "error",
    "recount/no-await-in-arguments": "error",
    "recount/no-module-level-mutable-state": "error",
    "recount/no-do-while": "error",
    "recount/prefer-run-main": "error",
    "recount/no-dynamic-import": "error",
    "recount/no-error-as-success": "error",
    "recount/no-hand-plural": "error",
    "recount/no-inline-service-yield": "error",
    "recount/no-map-error-passthrough": "error",
    "recount/no-service-params": "error",
    "recount/prefer-effect-fn": "error",
    "recount/prefer-effect-gen": "error",
    "recount/prefer-nullish-jsx-guard": "error",
    "recount/repository-verbs": "error",
    "recount/service-binding-name": "error",
    "recount/rpc-tag-case": "error",
    "recount/service-key": "error",
    "recount/service-layer-of": "error",
    "recount/service-shape-interface": "error",
    "recount/service-static-layer": "error",
    // @effect/vitest re-exports Vitest and adds it.effect; frontend packages override this below.
    "eslint/no-restricted-imports": [
      "error",
      {
        paths: [...effectVitestImportPaths, workspaceWriteOrderValueImport],
        patterns: restrictedImportPatterns,
      },
    ],
    "@stylexjs/sort-keys": "error",
    "anti-slop-effect/no-manual-tag-comparison": "error",
    "anti-slop-effect/no-manual-tagged-construction": "error",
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
    "eslint/no-inline-comments": "off",
    // Function declarations hoist. Values are defined above their first use.
    "eslint/no-use-before-define": [
      "error",
      { functions: false, classes: true, variables: true },
    ],
    "import/no-default-export": "error",
    "eslint/sort-keys": "off",
    "import/extensions": [
      "error",
      "always",
      { ignorePackages: true, checkTypeImports: true },
    ],
    "oxc/no-accumulating-spread": "error",
    // Disabled because: Effect's Schema.TaggedError superclass is a factory, not an error throw.
    "unicorn/throw-new-error": "off",
    // Disabled because: Effect's data-first APIs (Effect.forEach, Array.map) take the callback second, which the rule reads as a thisArg.
    "unicorn/no-array-method-this-argument": "off",
    "typescript/array-type": ["error", { default: "generic" }],
  },
  overrides: [
    {
      files: ["apps/**", "packages/**"],
      rules: {
        "recount/effect-requires-concurrency": "error",
        "recount/effect-die-requires-error": "error",
        "recount/no-raw-command-dispatch": "error",
      },
    },
    {
      files: ["packages/db/src/transaction.*.ts"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          {
            paths: effectVitestImportPaths,
            patterns: restrictedImportPatterns,
          },
        ],
      },
    },
    {
      // Tests and their harness dispatch single Commands the way a push does.
      files: ["**/tests/**"],
      rules: { "recount/no-raw-command-dispatch": "off" },
    },
    {
      files: ["**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts", "**/*.spec.tsx"],
      rules: {
        "recount/effect-requires-concurrency": "off",
        "recount/no-dynamic-import": "off",
        "recount/no-manual-effect-runtime-in-tests": "error",
        // Fixtures build fixed dates; tests control "now" through TestClock.
        "effecttsgo/global-date": "off",
        "effecttsgo/global-date-in-effect": "off",
      },
    },
    {
      files: ["packages/app-ui/**", "packages/ui/**"],
      plugins: reactLint.plugins,
      rules: {
        ...reactLint.rules,
        // React code runs outside Effect, so these globals have no Effect service to use.
        "effecttsgo/global-console": "off",
        "effecttsgo/global-timers": "off",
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
              workspaceWriteOrderValueImport,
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
        "alchemy.run.ts",
        "stacks/*.ts",
        "tools/oxlint/recount/index.ts",
      ],
      rules: { "import/no-default-export": "off" },
    },
    {
      // Oxlint runs plugin rules synchronously, outside an Effect runtime.
      files: ["tools/oxlint/**"],
      rules: { "effecttsgo/node-builtin-import": "off" },
    },
    {
      files: ["**/*.ts", "**/*.tsx"],
      // The JS rule flags valid schema value/type pairs; TypeScript checks redeclarations.
      rules: { "eslint/no-redeclare": "off" },
    },
    ...scopeOverrides(
      "packages/app-ui",
      ultraciteOxlintTanstack.overrides ?? []
    ),
    {
      files: ["apps/landing/**"],
      ...reactLint,
    },
    ...scopeOverrides("apps/landing", ultraciteOxlintTanstack.overrides ?? []),
  ],
} satisfies OxlintConfig;
