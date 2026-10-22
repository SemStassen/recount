import { eslintCompatPlugin } from "vite-plus/lint/plugins";

import { booleanNamingRule } from "./rules/boolean-naming.ts";
import { importOwnershipRule } from "./rules/import-ownership.ts";
import { noDirectEnvRule } from "./rules/no-direct-env.ts";
import { noInstanceofPassthroughRemapRule } from "./rules/no-instanceof-passthrough-remap.ts";
import { preferNullishJsxGuardRule } from "./rules/prefer-nullish-jsx-guard.ts";

export default eslintCompatPlugin({
  meta: { name: "recount" },
  rules: {
    "boolean-naming": booleanNamingRule,
    "import-ownership": importOwnershipRule,
    "no-direct-env": noDirectEnvRule,
    "no-instanceof-passthrough-remap": noInstanceofPassthroughRemapRule,
    "prefer-nullish-jsx-guard": preferNullishJsxGuardRule,
  },
});
