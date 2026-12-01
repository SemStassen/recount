import { eslintCompatPlugin } from "vite-plus/lint/plugins";

import { acquireReleaseConstructsInAcquireBodyRule } from "./rules/acquire-release-constructs-in-acquire-body.ts";
import { noSharedPendingCacheRule } from "./rules/no-shared-pending-cache.ts";
import { noSleepInLoopRule } from "./rules/no-sleep-in-loop.ts";
import { retainNeedsStagePolicyRule } from "./rules/retain-needs-stage-policy.ts";
import { sharedWaitersRule } from "./rules/shared-waiters.ts";

const ratstackPlugin = eslintCompatPlugin({
  meta: { name: "ratstack" },
  rules: {
    "acquire-release-constructs-in-acquire-body":
      acquireReleaseConstructsInAcquireBodyRule,
    "no-shared-pending-cache": noSharedPendingCacheRule,
    "no-sleep-in-loop": noSleepInLoopRule,
    "retain-needs-stage-policy": retainNeedsStagePolicyRule,
    "shared-waiters": sharedWaitersRule,
  },
});

export default ratstackPlugin;
