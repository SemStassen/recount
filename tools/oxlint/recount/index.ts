import { eslintCompatPlugin } from "vite-plus/lint/plugins";

import { actionIdMatchesBindingRule } from "./rules/action-id-matches-binding.ts";
import { atomLifetimeRule } from "./rules/atom-lifetime.ts";
import { booleanNamingRule } from "./rules/boolean-naming.ts";
import { capabilityNameRule } from "./rules/capability-name.ts";
import { capabilityRolesRule } from "./rules/capability-roles.ts";
import { commandTagMatchesBindingRule } from "./rules/command-tag-matches-binding.ts";
import { componentPropsInterfaceRule } from "./rules/component-props-interface.ts";
import { directiveReasonRule } from "./rules/directive-reason.ts";
import { effectDieRequiresErrorRule } from "./rules/effect-die-requires-error.ts";
import { effectFnWrapperPipeableRule } from "./rules/effect-fn-wrapper-pipeable.ts";
import { effectRequiresConcurrencyRule } from "./rules/effect-requires-concurrency.ts";
import { fileNameMatchesExportRule } from "./rules/file-name-matches-export.ts";
import { identifierCaseRule } from "./rules/identifier-case.ts";
import { importOwnershipRule } from "./rules/import-ownership.ts";
import { layerNamingRule } from "./rules/layer-naming.ts";
import { noActionSpreadRule } from "./rules/no-action-spread.ts";
import { noAtomInComponentRule } from "./rules/no-atom-in-component.ts";
import { noBoundSchemaCodecRule } from "./rules/no-bound-schema-codec.ts";
import { noCompoundTernaryRule } from "./rules/no-compound-ternary.ts";
import { noDirectEnvRule } from "./rules/no-direct-env.ts";
import { noDynamicImportRule } from "./rules/no-dynamic-import.ts";
import { noErrorAsSuccessRule } from "./rules/no-error-as-success.ts";
import { noExitMatchToastRule } from "./rules/no-exit-match-toast.ts";
import { noHandPluralRule } from "./rules/no-hand-plural.ts";
import { noInlineServiceYieldRule } from "./rules/no-inline-service-yield.ts";
import { noManualEffectRuntimeInTestsRule } from "./rules/no-manual-effect-runtime-in-tests.ts";
import { noMapErrorPassthroughRule } from "./rules/no-map-error-passthrough.ts";
import { noModuleLevelMutableStateRule } from "./rules/no-module-level-mutable-state.ts";
import { noPendingStateRule } from "./rules/no-pending-state.ts";
import { noRawCommandDispatchRule } from "./rules/no-raw-command-dispatch.ts";
import { noServiceParamsRule } from "./rules/no-service-params.ts";
import { noTaggedUnionGuardsRule } from "./rules/no-tagged-union-guards.ts";
import { oneAwaitPerCallRule } from "./rules/one-await-per-call.ts";
import { operationTagCaseRule } from "./rules/operation-tag-case.ts";
import { operationTakesCommandRule } from "./rules/operation-takes-command.ts";
import { preferEffectFnRule } from "./rules/prefer-effect-fn.ts";
import { preferEffectGenRule } from "./rules/prefer-effect-gen.ts";
import { preferRunMainRule } from "./rules/prefer-run-main.ts";
import { repositoryVerbsRule } from "./rules/repository-verbs.ts";
import { serviceBindingNameRule } from "./rules/service-binding-name.ts";
import { serviceKeyRule } from "./rules/service-key.ts";
import { serviceLayerOfRule } from "./rules/service-layer-of.ts";
import { serviceShapeInterfaceRule } from "./rules/service-shape-interface.ts";
import { serviceStaticLayerRule } from "./rules/service-static-layer.ts";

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
    "command-tag-matches-binding": commandTagMatchesBindingRule,
    "component-props-interface": componentPropsInterfaceRule,
    "effect-requires-concurrency": effectRequiresConcurrencyRule,
    "effect-die-requires-error": effectDieRequiresErrorRule,
    "file-name-matches-export": fileNameMatchesExportRule,
    "identifier-case": identifierCaseRule,
    "import-ownership": importOwnershipRule,
    "layer-naming": layerNamingRule,
    "no-bound-schema-codec": noBoundSchemaCodecRule,
    "no-compound-ternary": noCompoundTernaryRule,
    "no-direct-env": noDirectEnvRule,
    "effect-fn-wrapper-pipeable": effectFnWrapperPipeableRule,
    "directive-reason": directiveReasonRule,
    "one-await-per-call": oneAwaitPerCallRule,
    "no-manual-effect-runtime-in-tests": noManualEffectRuntimeInTestsRule,
    "no-module-level-mutable-state": noModuleLevelMutableStateRule,
    "no-raw-command-dispatch": noRawCommandDispatchRule,
    "prefer-run-main": preferRunMainRule,
    "no-dynamic-import": noDynamicImportRule,
    "no-error-as-success": noErrorAsSuccessRule,
    "no-hand-plural": noHandPluralRule,
    "no-inline-service-yield": noInlineServiceYieldRule,
    "no-map-error-passthrough": noMapErrorPassthroughRule,
    "no-service-params": noServiceParamsRule,
    "no-tagged-union-guards": noTaggedUnionGuardsRule,
    "operation-tag-case": operationTagCaseRule,
    "operation-takes-command": operationTakesCommandRule,
    "prefer-effect-fn": preferEffectFnRule,
    "prefer-effect-gen": preferEffectGenRule,
    "repository-verbs": repositoryVerbsRule,
    "service-binding-name": serviceBindingNameRule,
    "service-key": serviceKeyRule,
    "service-layer-of": serviceLayerOfRule,
    "service-shape-interface": serviceShapeInterfaceRule,
    "service-static-layer": serviceStaticLayerRule,
  },
});
