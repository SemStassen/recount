import { presets, strict } from "@effect/tsgo/oxlint-presets";
import type { OxlintConfig } from "vite-plus/lint";

const effectRules = Object.values(presets).flatMap((preset) =>
  Object.keys(preset.rules ?? {})
);

export const effectLint = {
  ...strict,
  rules: {
    ...Object.fromEntries(effectRules.map((rule) => [rule, "error"])),
    // Written for library authors. Recount has no public API to keep stable.
    "effecttsgo/api-stability-leak": "off",
    "effecttsgo/missing-pipeable-signature": "off",
    // Recount uses these APIs on purpose and pins the Effect version.
    "effecttsgo/unstable-api-usage": "off",
    // Native array, string and record methods are clear. The Effect modules add no safety there.
    "effecttsgo/prefer-effect-array": "off",
    "effecttsgo/prefer-effect-string": "off",
    "effecttsgo/prefer-effect-record": "off",
    // Effect maintainers write `new XError()` too. `.make` stays for brands and structs.
    "effecttsgo/new-schema-class": "off",
    // `typescript/strict-boolean-expressions` does the same with options, such as nullable objects.
    "effecttsgo/strict-boolean-expressions": "off",
    // React handlers, Electron and Workers code are async at the edge of Effect.
    "effecttsgo/async-function": "off",
    // Execution Layers are provided for each request (ADR-0005).
    "effecttsgo/strict-effect-provide": "off",
    // `recount/service-key` checks keys by package and capability, which this rule cannot express.
    "effecttsgo/deterministic-keys": "off",
    // Synchronous decoding is correct in React render and in form validation.
    "effecttsgo/schema-sync": "off",
    // A failure that no caller recovers from dies, so `Effect.try` needs no catch.
    "effecttsgo/effect-try-without-catch": "off",
    // Conflicts with `recount/prefer-effect-gen`, which keeps pipes short.
    "effecttsgo/missed-pipeable-opportunity": "off",
    // `recount/no-direct-env` also covers `import.meta.env`.
    "effecttsgo/process-env": "off",
    // `recount/effect-requires-concurrency` also covers validate, filter, partition and replicateEffect, options
    // passed as a variable, and "unbounded" over a runtime-sized collection.
    "effecttsgo/missing-concurrency-option": "off",
    // `recount/one-await-per-call` reports only a call that runs two effects in its arguments.
    "effecttsgo/yield-in-call-argument": "off",
    // JSON for keys, logs and wire bodies is not untrusted input.
    "effecttsgo/global-json": "off",
    "effecttsgo/global-json-in-effect": "off",
    // Each error's literal `_tag` already makes its type distinct.
    "effecttsgo/schema-class-missing-brand": "off",
  },
} satisfies OxlintConfig;
