import { eslintCompatPlugin } from "vite-plus/lint/plugins";

import { actionIdMatchesBindingRule } from "./rules/action-id-matches-binding.ts";
import { atomLifetimeRule } from "./rules/atom-lifetime.ts";
import { booleanNamingRule } from "./rules/boolean-naming.ts";
import { capabilityNameRule } from "./rules/capability-name.ts";
import { capabilityRolesRule } from "./rules/capability-roles.ts";
import { commandConventionsRule } from "./rules/command-conventions.ts";
import { componentPropsInterfaceRule } from "./rules/component-props-interface.ts";
import { directiveReasonRule } from "./rules/directive-reason.ts";
import { effectDieRequiresErrorRule } from "./rules/effect-die-requires-error.ts";
import { effectFnStyleRule } from "./rules/effect-fn-style.ts";
import { effectRequiresConcurrencyRule } from "./rules/effect-requires-concurrency.ts";
import { fileNameMatchesExportRule } from "./rules/file-name-matches-export.ts";
import { identifierCaseRule } from "./rules/identifier-case.ts";
import { importOwnershipRule } from "./rules/import-ownership.ts";
import { layerNamingRule } from "./rules/layer-naming.ts";
import { noActionSpreadRule } from "./rules/no-action-spread.ts";
import { noAtomInComponentRule } from "./rules/no-atom-in-component.ts";
import { noDirectEnvRule } from "./rules/no-direct-env.ts";
import { noErrorAsSuccessRule } from "./rules/no-error-as-success.ts";
import { noExitMatchToastRule } from "./rules/no-exit-match-toast.ts";
import { noInlineServiceYieldRule } from "./rules/no-inline-service-yield.ts";
import { noManualEffectRuntimeInTestsRule } from "./rules/no-manual-effect-runtime-in-tests.ts";
import { noMapErrorPassthroughRule } from "./rules/no-map-error-passthrough.ts";
import { noModuleLevelMutableStateRule } from "./rules/no-module-level-mutable-state.ts";
import { noPendingStateRule } from "./rules/no-pending-state.ts";
import { noProtocolErrorsRule } from "./rules/no-protocol-errors.ts";
import { noServiceParamsRule } from "./rules/no-service-params.ts";
import { noTaggedUnionGuardsRule } from "./rules/no-tagged-union-guards.ts";
import { oneAwaitPerCallRule } from "./rules/one-await-per-call.ts";
import { preferRunMainRule } from "./rules/prefer-run-main.ts";
import { repositoryVerbsRule } from "./rules/repository-verbs.ts";
import { serviceConventionsRule } from "./rules/service-conventions.ts";
import { srcTestPlacementRule } from "./rules/src-test-placement.ts";

export default eslintCompatPlugin({
  meta: { name: "recount" },
  rules: {
    "action-id-matches-binding": actionIdMatchesBindingRule,
    "atom-lifetime": atomLifetimeRule,
    "no-action-spread": noActionSpreadRule,
    "no-atom-in-component": noAtomInComponentRule,
    "no-exit-match-toast": noExitMatchToastRule,
    "no-pending-state": noPendingStateRule,
    "boolean-naming": booleanNamingRule,
    "capability-name": capabilityNameRule,
    "capability-roles": capabilityRolesRule,
    "command-conventions": commandConventionsRule,
    "component-props-interface": componentPropsInterfaceRule,
    "directive-reason": directiveReasonRule,
    "effect-die-requires-error": effectDieRequiresErrorRule,
    "effect-fn-style": effectFnStyleRule,
    "effect-requires-concurrency": effectRequiresConcurrencyRule,
    "file-name-matches-export": fileNameMatchesExportRule,
    "identifier-case": identifierCaseRule,
    "import-ownership": importOwnershipRule,
    "layer-naming": layerNamingRule,
    "no-direct-env": noDirectEnvRule,
    "no-error-as-success": noErrorAsSuccessRule,
    "no-inline-service-yield": noInlineServiceYieldRule,
    "no-manual-effect-runtime-in-tests": noManualEffectRuntimeInTestsRule,
    "no-map-error-passthrough": noMapErrorPassthroughRule,
    "no-module-level-mutable-state": noModuleLevelMutableStateRule,
    "no-protocol-errors": noProtocolErrorsRule,
    "no-service-params": noServiceParamsRule,
    "no-tagged-union-guards": noTaggedUnionGuardsRule,
    "one-await-per-call": oneAwaitPerCallRule,
    "prefer-run-main": preferRunMainRule,
    "repository-verbs": repositoryVerbsRule,
    "service-conventions": serviceConventionsRule,
    "src-test-placement": srcTestPlacementRule,
  },
});
