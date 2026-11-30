import { eslintCompatPlugin } from "vite-plus/lint/plugins";

import { noManualTagComparisonRule } from "./rules/no-manual-tag-comparison.ts";
import { noManualTaggedConstructionRule } from "./rules/no-manual-tagged-construction.ts";
import { noManualTaggedTypeRule } from "./rules/no-manual-tagged-type.ts";
import { preferTaggedErrorHandlingRule } from "./rules/prefer-tagged-error-handling.ts";
import { requireCauseWhenNarrowingRule } from "./rules/require-cause-when-narrowing.ts";
import { requireOperationSpanRule } from "./rules/require-operation-span.ts";

const antiSlopEffectPlugin = eslintCompatPlugin({
	meta: { name: "anti-slop-effect" },
	rules: {
		"no-manual-tag-comparison": noManualTagComparisonRule,
		"no-manual-tagged-construction": noManualTaggedConstructionRule,
		"no-manual-tagged-type": noManualTaggedTypeRule,
		"prefer-tagged-error-handling": preferTaggedErrorHandlingRule,
		"require-cause-when-narrowing": requireCauseWhenNarrowingRule,
		"require-operation-span": requireOperationSpanRule,
	},
});

export default antiSlopEffectPlugin;
