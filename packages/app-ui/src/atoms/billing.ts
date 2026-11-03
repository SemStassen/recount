import { BillingSettings, HourlyRate } from "@recount/domain/billing";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const BillingView = Schema.Struct({
  settings: BillingSettings,
  hourlyRates: Schema.Array(HourlyRate),
});

export type BillingView = typeof BillingView.Type;

export const getBillingQuery = workspaceQuery("v1/billing/get", {
  schema: BillingView,
  reactivityKeys: workspaceReactivityKeys("billing"),
});
