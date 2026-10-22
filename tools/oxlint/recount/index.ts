import { eslintCompatPlugin } from "vite-plus/lint/plugins";

import { booleanNamingRule } from "./rules/boolean-naming.ts";
import { effectAllRequiresConcurrencyRule } from "./rules/effect-all-requires-concurrency.ts";
import { effectDieRequiresErrorRule } from "./rules/effect-die-requires-error.ts";
import { importOwnershipRule } from "./rules/import-ownership.ts";
import { noDirectEnvRule } from "./rules/no-direct-env.ts";
import { noDynamicImportRule } from "./rules/no-dynamic-import.ts";
import { noInstanceofPassthroughRemapRule } from "./rules/no-instanceof-passthrough-remap.ts";
import { preferNullishJsxGuardRule } from "./rules/prefer-nullish-jsx-guard.ts";

export default eslintCompatPlugin({
  meta: { name: "recount" },
  rules: {
    "boolean-naming": booleanNamingRule,
    "effect-all-requires-concurrency": effectAllRequiresConcurrencyRule,
    "effect-die-requires-error": effectDieRequiresErrorRule,
    "import-ownership": importOwnershipRule,
    "no-direct-env": noDirectEnvRule,
    "no-dynamic-import": noDynamicImportRule,
    "no-instanceof-passthrough-remap": noInstanceofPassthroughRemapRule,
    "prefer-nullish-jsx-guard": preferNullishJsxGuardRule,
  },
});
