import { defineRule } from "vite-plus/lint/plugins";

import {
	isMatchPatternObject,
	isStringLiteral,
	propertyName,
} from "../shared/tagged-values.ts";

export const noManualTaggedConstructionRule = defineRule({
	meta: {
		type: "problem",
		docs: {
			description:
				"Construct tagged values with their existing Effect constructor instead of writing `_tag` manually.",
		},
		messages: {
			manualConstruction:
				"This object literal writes `_tag` by hand. Hand-constructed tagged objects skip constructor defaults, brands and validation. Fix: use the Schema `.make` constructor, `new XError(...)`, or `Data.taggedEnum` variant constructor.",
		},
	},
	createOnce(context) {
		return {
			ObjectExpression(node) {
				if (isMatchPatternObject(node)) return;
				const tag = node.properties.find(
					(property) =>
						property.type === "Property" &&
						propertyName(property) === "_tag" &&
						isStringLiteral(property.value),
				);
				if (tag !== undefined) {
					context.report({ node: tag, messageId: "manualConstruction" });
				}
			},
		};
	},
});
