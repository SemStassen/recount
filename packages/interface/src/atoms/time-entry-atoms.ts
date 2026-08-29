import { AppRpcClient, voidPayload } from "#/lib/services/rpc-client.ts";

export const activeTimerQuery = AppRpcClient.query(
  "v1/time-tracking/get-active-timer",
  voidPayload
);

export const startTimerMutation = AppRpcClient.mutation(
  "v1/time-tracking/start-timer"
);

export const stopTimerMutation = AppRpcClient.mutation(
  "v1/time-tracking/stop-timer"
);
