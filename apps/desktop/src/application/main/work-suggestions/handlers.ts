import type { WorkSuggestions } from "@recount/interface/platform";

import { applicationIpc } from "../../bridge/application-bridge.ts";

const { workSuggestions } = applicationIpc;

export const createWorkSuggestionIpcHandlers = (host: WorkSuggestions) => ({
  [workSuggestions.generate.channel]: workSuggestions.generate.handle(
    (request) => host.generate(request)
  ),
  [workSuggestions.progress.channel]: workSuggestions.progress.handle(
    ({ runId }) => host.progress(runId)
  ),
  [workSuggestions.cancel.channel]: workSuggestions.cancel.handle(({ runId }) =>
    host.cancel(runId)
  ),
});
