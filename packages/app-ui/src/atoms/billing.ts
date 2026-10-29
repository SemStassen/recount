import { BillingSettings, HourlyRate } from "@recount/domain/billing";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const billingReactivityKeys = workspaceReactivityKeys("billing");

const Billing = Schema.Struct({
  settings: BillingSettings,
  hourlyRates: Schema.Array(HourlyRate),
});

export type Billing = typeof Billing.Type;

export const getBillingQuery = workspaceQuery("v1/billing/get", {
  schema: Billing,
  reactivityKeys: billingReactivityKeys,
});
