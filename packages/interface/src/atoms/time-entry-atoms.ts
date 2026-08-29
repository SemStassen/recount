import { AppRpcClient } from "#/lib/services/rpc-client.ts";

export const startTimerMutation = AppRpcClient.mutation(
  "v1/time-tracking/start-timer"
);

export const stopTimerMutation = AppRpcClient.mutation(
  "v1/time-tracking/stop-timer"
);
