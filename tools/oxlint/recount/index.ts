import { eslintCompatPlugin } from "@oxlint/plugins";

import { preferNullishJsxGuardRule } from "./rules/prefer-nullish-jsx-guard.ts";

export default eslintCompatPlugin({
  meta: { name: "recount" },
  rules: { "prefer-nullish-jsx-guard": preferNullishJsxGuardRule },
});
