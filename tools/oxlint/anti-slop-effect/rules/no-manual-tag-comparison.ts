import { defineRule } from "vite-plus/lint/plugins";

import {
	isInsideBroadEffectHandler,
	isTagMember,
	tagMemberFromComparison,
} from "../shared/tagged-values.ts";

export const noManualTagComparisonRule = defineRule({
	meta: {
		type: "problem",
		docs: {
			description:
				"Use Effect Match or Predicate helpers instead of manually branching on `_tag`.",
		},
		messages: {
			manualComparison:
				"This comparison branches on `_tag` by hand. Manual `_tag` checks miss exhaustiveness and narrow only one branch. Fix: use `Match.tag` / `Match.tags`, a `Schema.TaggedUnion` `.match` / `.isAnyOf`, or `Predicate.isTagged`.",
			manualSwitch:
				"This switch branches on `_tag` by hand. Switching on `_tag` does not check exhaustiveness automatically. Fix: use `Match.value(value).pipe(Match.tag(...), Match.exhaustive)` or a `Schema.TaggedUnion` `.match` helper.",
		},
	},
	createOnce(context) {
		return {
			BinaryExpression(node) {
				if (
					tagMemberFromComparison(node) === undefined ||
					isInsideBroadEffectHandler(node)
				) {
					return;
				}
				context.report({ node, messageId: "manualComparison" });
			},
			SwitchStatement(node) {
				if (
					!isTagMember(node.discriminant) ||
					isInsideBroadEffectHandler(node)
				) {
					return;
				}
				context.report({ node, messageId: "manualSwitch" });
			},
		};
	},
});
