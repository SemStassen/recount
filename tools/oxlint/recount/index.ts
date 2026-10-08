import { eslintCompatPlugin } from "vite-plus/lint/plugins";

import { booleanNamingRule } from "./rules/boolean-naming.ts";
import { noDirectEnvRule } from "./rules/no-direct-env.ts";
import { preferNullishJsxGuardRule } from "./rules/prefer-nullish-jsx-guard.ts";

export default eslintCompatPlugin({
  meta: { name: "recount" },
  rules: {
    "boolean-naming": booleanNamingRule,
    "no-direct-env": noDirectEnvRule,
    "prefer-nullish-jsx-guard": preferNullishJsxGuardRule,
  },
});
