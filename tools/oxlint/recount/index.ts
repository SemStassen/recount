import { eslintCompatPlugin } from "@oxlint/plugins";

import { booleanNamingRule } from "./rules/boolean-naming.ts";
import { preferNullishJsxGuardRule } from "./rules/prefer-nullish-jsx-guard.ts";

export default eslintCompatPlugin({
  meta: { name: "recount" },
  rules: {
    "boolean-naming": booleanNamingRule,
    "prefer-nullish-jsx-guard": preferNullishJsxGuardRule,
  },
});
